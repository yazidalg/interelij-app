import "server-only";
import { Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import type { EncodedProof } from "@/lib/zk";
import { serverEnv } from "./env";
import { ContractError, invokeContract, readContract } from "./stellar";

// Client for the registry contract (contracts/contracts/registry). Program ids are used as Soroban Symbols.

/** Error codes from the contract's `Error` enum. */
export const RegistryErrorCode = {
  NotInField: 1,
  DuplicateCommitment: 2,
  TreeFull: 3,
  UnknownRoot: 4,
  NullifierUsed: 5,
  InvalidProof: 6,
  WindowClosed: 7,
} as const;

const registryId = () => publicConfig.registryContractId || serverEnv("NEXT_PUBLIC_REGISTRY_CONTRACT_ID");
const admin = () => Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"));
const sym = (s: string) => nativeToScVal(s, { type: "symbol" });
const u256 = (v: bigint) => nativeToScVal(v, { type: "u256" });
const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
const bytes = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));

export async function registerCommitment(programId: string, commitment: bigint) {
  const { hash, result } = await invokeContract(admin(), registryId(), "register_commitment", [sym(programId), u256(commitment)]);
  return { txHash: hash, leafIndex: Number(result) };
}

export async function setObjectionWindow(programId: string, stage: number, open: boolean) {
  const { hash } = await invokeContract(admin(), registryId(), "set_objection_window", [
    sym(programId),
    u32(stage),
    xdr.ScVal.scvBool(open),
  ]);
  return hash;
}

/**
 * Submits an anonymous objection. The backend's key only pays the fee: the proof is the authorization,
 * and relaying keeps the donor's wallet off the objection transaction.
 */
export async function submitObjection(programId: string, stage: number, proof: EncodedProof, root: bigint, nullifierHash: bigint) {
  const proofVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: sym("a"), val: bytes(proof.a) }),
    new xdr.ScMapEntry({ key: sym("b"), val: bytes(proof.b) }),
    new xdr.ScMapEntry({ key: sym("c"), val: bytes(proof.c) }),
  ]);
  const { hash, result } = await invokeContract(admin(), registryId(), "submit_objection", [
    sym(programId),
    proofVal,
    u256(root),
    u256(nullifierHash),
    u32(stage),
  ]);
  return { txHash: hash, count: Number(result) };
}

export async function getRegistryRoot(programId: string): Promise<bigint> {
  return BigInt(await readContract(registryId(), "root", [sym(programId)]));
}

export type StageObjections = { objections: number; donors: number; held: boolean; windowOpen: boolean };

export async function getStageObjections(programId: string, stage: number): Promise<StageObjections> {
  const id = registryId();
  const [objections, donors, held, windowOpen] = await Promise.all([
    readContract(id, "objection_count", [sym(programId), u32(stage)]),
    readContract(id, "donor_count", [sym(programId)]),
    readContract(id, "is_held", [sym(programId), u32(stage)]),
    readContract(id, "window_open", [sym(programId), u32(stage)]),
  ]);
  return { objections: Number(objections), donors: Number(donors), held: Boolean(held), windowOpen: Boolean(windowOpen) };
}

export { ContractError };
