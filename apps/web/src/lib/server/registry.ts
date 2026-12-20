import "server-only";
import { Address, Keypair, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { programRegistryId, type Program } from "@/lib/program";
import type { EncodedProof } from "@/lib/zk";
import { serverEnv } from "./env";
import { ContractError, DonationVerifyError, extractTransfers, fromUnits, invokeContract, readContract } from "./stellar";

// Client for the registry contract (contracts/contracts/registry). Program ids are used as Soroban Symbols.
// Each program names its registry: version 1 programs use the legacy one (NEXT_PUBLIC_REGISTRY_CONTRACT_ID),
// version 2 programs the version 3 registry with atomic donate (their registryContractId).

/** Error codes from the contract's `Error` enum. */
export const RegistryErrorCode = {
  NotInField: 1,
  DuplicateCommitment: 2,
  TreeFull: 3,
  UnknownRoot: 4,
  NullifierUsed: 5,
  InvalidProof: 6,
  WindowClosed: 7,
  MalformedVerifyingKey: 8,
  EscrowAlreadySet: 9,
  UnknownProgram: 10,
  BelowMinimum: 11,
  ApproverChanged: 12,
  TokenMismatch: 13,
} as const;

/** What the registry functions need from a program: its id and which registry holds it. */
export type RegistryProgram = Pick<Program, "id" | "registryContractId">;

const registryOf = (p: RegistryProgram) => programRegistryId(p) || serverEnv("NEXT_PUBLIC_REGISTRY_CONTRACT_ID");
const admin = () => Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"));
const sym = (s: string) => nativeToScVal(s, { type: "symbol" });
const u256 = (v: bigint) => nativeToScVal(v, { type: "u256" });
const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const addr = (a: string) => new Address(a).toScVal();
const bytes = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));

/** Legacy programs only: the backend appends a commitment after verifying a separate USDC transfer. */
export async function registerCommitment(program: RegistryProgram, commitment: bigint) {
  const { hash, result } = await invokeContract(admin(), registryOf(program), "register_commitment", [
    sym(program.id),
    u256(commitment),
  ]);
  return { txHash: hash, leafIndex: Number(result) };
}

/**
 * Version 2 programs, once at creation: where `donate` sends the program's USDC, and the escrow's Trustless Work
 * approver (the program's steward account). `donate` refuses if the escrow's approver later differs.
 * `minUnits` 0 means the contract default (1 USDC). Returns the tx hash.
 */
export async function setProgramEscrow(
  registryId: string,
  programId: string,
  escrow: string,
  approver: string,
  minUnits: bigint = BigInt(0),
): Promise<string> {
  const { hash } = await invokeContract(admin(), registryId, "set_program_escrow", [
    sym(programId),
    addr(escrow),
    addr(publicConfig.usdcContractId || serverEnv("NEXT_PUBLIC_USDC_CONTRACT_ID")),
    addr(approver),
    i128(minUnits),
  ]);
  return hash;
}

export async function setObjectionWindow(program: RegistryProgram, stage: number, open: boolean) {
  const { hash } = await invokeContract(admin(), registryOf(program), "set_objection_window", [
    sym(program.id),
    u32(stage),
    xdr.ScVal.scvBool(open),
  ]);
  return hash;
}

/**
 * Submits an anonymous objection. The backend's key only pays the fee: the proof is the authorization,
 * and relaying keeps the donor's wallet off the objection transaction.
 */
export async function submitObjection(
  program: RegistryProgram,
  stage: number,
  proof: EncodedProof,
  root: bigint,
  nullifierHash: bigint,
) {
  const proofVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: sym("a"), val: bytes(proof.a) }),
    new xdr.ScMapEntry({ key: sym("b"), val: bytes(proof.b) }),
    new xdr.ScMapEntry({ key: sym("c"), val: bytes(proof.c) }),
  ]);
  const { hash, result } = await invokeContract(admin(), registryOf(program), "submit_objection", [
    sym(program.id),
    proofVal,
    u256(root),
    u256(nullifierHash),
    u32(stage),
  ]);
  return { txHash: hash, count: Number(result) };
}

export async function getRegistryRoot(program: RegistryProgram): Promise<bigint> {
  return BigInt(await readContract(registryOf(program), "root", [sym(program.id)]));
}

export type StageObjections = { objections: number; donors: number; held: boolean; windowOpen: boolean };

export async function getStageObjections(program: RegistryProgram, stage: number): Promise<StageObjections> {
  const id = registryOf(program);
  const [objections, donors, held, windowOpen] = await Promise.all([
    readContract(id, "objection_count", [sym(program.id), u32(stage)]),
    readContract(id, "donor_count", [sym(program.id)]),
    readContract(id, "is_held", [sym(program.id), u32(stage)]),
    readContract(id, "window_open", [sym(program.id), u32(stage)]),
  ]);
  return { objections: Number(objections), donors: Number(donors), held: Boolean(held), windowOpen: Boolean(windowOpen) };
}

/** The `donated` event of registry `donate`: one USDC transfer into the escrow and the commitment's leaf. */
export type DonatedEvent = { programId: string; commitment: bigint; leafIndex: number; root: bigint; amountUnits: bigint };

/** Pulls `donated` events emitted by `registryId` out of a transaction's contract events. */
export function extractDonatedEvents(events: xdr.ContractEvent[][], registryId: string): DonatedEvent[] {
  const out: DonatedEvent[] = [];
  for (const ev of events.flat()) {
    if (!ev.contractId || Address.contract(ev.contractId.toXdrObject()).toString() !== registryId) continue;
    const { topics: rawTopics, data: rawData } = ev.body.v0;
    const topics = rawTopics.map((t) => scValToNative(t));
    if (topics[0] !== "donated" || topics.length !== 2) continue;
    const d = scValToNative(rawData) as { commitment: bigint; leaf_index: number; root: bigint; amount: bigint };
    out.push({
      programId: String(topics[1]),
      commitment: BigInt(d.commitment),
      leafIndex: Number(d.leaf_index),
      root: BigInt(d.root),
      amountUnits: BigInt(d.amount),
    });
  }
  return out;
}

/**
 * Version 2 programs: confirms `txHash` succeeded and is one registry `donate` for this program that moved USDC
 * into its escrow and appended `commitment`. Returns the amount and the leaf index from the tx's own events, so
 * nothing is registered afterwards.
 */
export async function verifyAtomicDonation(
  txHash: string,
  program: Pick<Program, "id" | "registryContractId" | "escrowContractId">,
  commitment: bigint,
): Promise<{ amountUsdc: number; leafIndex: number }> {
  const res = await new rpc.Server(publicConfig.rpcUrl).getTransaction(txHash);
  if (res.status === rpc.Api.GetTransactionStatus.NOT_FOUND) throw new DonationVerifyError("Transaction not found yet");
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new DonationVerifyError("Transaction failed on chain");
  const events = res.events?.contractEventsXdr ?? [];
  const donated = extractDonatedEvents(events, registryOf(program)).filter((e) => e.programId === program.id);
  if (donated.length !== 1) throw new DonationVerifyError("Transaction is not a donation to this program");
  const [d] = donated;
  if (d.commitment !== commitment) throw new DonationVerifyError("This donation registered a different commitment");
  const usdc = publicConfig.usdcContractId || serverEnv("NEXT_PUBLIC_USDC_CONTRACT_ID");
  const paid = extractTransfers(events, usdc)
    .filter((t) => t.to === program.escrowContractId)
    .reduce((s, t) => s + t.amount, BigInt(0));
  if (paid !== d.amountUnits) throw new DonationVerifyError("Transaction did not send USDC to this program's escrow");
  return { amountUsdc: fromUnits(paid), leafIndex: d.leafIndex };
}

export { ContractError };
