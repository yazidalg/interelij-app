import "server-only";
import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  FeeBumpTransaction,
  Horizon,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { programRegistryId, type Program } from "@/lib/program";
import { fromUnits, toUnits } from "@/lib/server/stellar";
import { FIELD_P } from "@/lib/zk";

// Donations paid from the donor's own Stellar account (Freighter or any wallet): the server builds the call, the
// wallet signs it, and the server submits it. The donor is the transaction source and pays the XLM fee; nothing
// here signs with a server key.
//   Version 1 programs: a bare USDC SAC transfer(from, escrow, amount); the backend registers the commitment later.
//   Version 2 programs: registry donate(program, from, amount, commitment), which moves the USDC into the escrow
//   and appends the commitment in the same transaction. The donor authorizes donate and its nested transfer.

/** The program fields that decide how a donation is built and checked. */
export type DonationProgram = Pick<Program, "id" | "escrowContractId" | "version" | "registryContractId">;

/** A reason the donor's account cannot pay this donation; the message is shown to the donor as is. */
export class DonorAccountError extends Error {}

const NO_ACCOUNT =
  "This Stellar account does not exist on testnet yet. Fund it with test XLM first (for example with Friendbot in Freighter).";
const NO_TRUSTLINE = "This account has no USDC trustline. Add USDC (Circle, testnet) as an asset in your wallet, then try again.";
const NOT_ENOUGH = "Not enough USDC in your wallet for this amount. Get test USDC or lower the amount.";
const BELOW_MIN = "The smallest donation to this program is 1 USDC.";
const CLOSED = "This program cannot take donations right now: its escrow no longer matches what was set at creation.";

/** The registry's 1 USDC default minimum (DEFAULT_MIN_AMOUNT in the contract). */
export const MIN_DONATION_UNITS = BigInt(10_000_000);

/** Builds and simulates the donation with `from` as source; returns unsigned XDR. */
export async function buildDonationTx(
  from: string,
  program: DonationProgram,
  amountUsdc: number,
  commitment?: bigint,
): Promise<string> {
  const atomic = program.version === 2;
  if (atomic && commitment === undefined) throw new Error("A version 2 donation needs the donor's commitment");
  if (atomic && toUnits(amountUsdc) < MIN_DONATION_UNITS) throw new DonorAccountError(BELOW_MIN);

  let account: Horizon.AccountResponse;
  try {
    account = await new Horizon.Server(publicConfig.horizonUrl).loadAccount(from);
  } catch (e) {
    if (e && typeof e === "object" && "response" in e && (e as { response?: { status?: number } }).response?.status === 404) {
      throw new DonorAccountError(NO_ACCOUNT);
    }
    throw e;
  }
  const usdc = new Asset("USDC", publicConfig.usdcIssuer);
  const line = account.balances.find(
    (b) => "asset_code" in b && b.asset_code === usdc.getCode() && "asset_issuer" in b && b.asset_issuer === usdc.getIssuer(),
  );
  if (!line) throw new DonorAccountError(NO_TRUSTLINE);
  if (toUnits(Number(line.balance)) < toUnits(amountUsdc)) throw new DonorAccountError(NOT_ENOUGH);

  const units = nativeToScVal(toUnits(amountUsdc), { type: "i128" });
  const op = atomic
    ? new Contract(programRegistryId(program)).call(
        "donate",
        nativeToScVal(program.id, { type: "symbol" }),
        new Address(from).toScVal(),
        units,
        nativeToScVal(commitment, { type: "u256" }),
      )
    : new Contract(publicConfig.usdcContractId).call("transfer", new Address(from).toScVal(), new Address(program.escrowContractId).toScVal(), units);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: publicConfig.networkPassphrase })
    .setTimeout(300) // time for the donor to read and approve in the wallet
    .addOperation(op)
    .build();
  try {
    // Simulation records the donor's auth for donate and the nested USDC transfer as source-account credentials,
    // so the wallet's one transaction signature covers both.
    const prepared = await new rpc.Server(publicConfig.rpcUrl).prepareTransaction(tx);
    return prepared.toXDR();
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    if (atomic) {
      // Registry errors: #11 below the minimum, #12 approver changed, #13 token mismatch.
      if (/Error\(Contract, #11\)/.test(msg)) throw new DonorAccountError(BELOW_MIN);
      if (/Error\(Contract, #1[23]\)/.test(msg)) throw new DonorAccountError(CLOSED);
      if (/insufficient|underfunded/i.test(msg)) throw new DonorAccountError(NOT_ENOUGH);
      throw e;
    }
    // USDC Stellar Asset Contract: #10 balance too low, #13 trustline missing.
    if (/Error\(Contract, #10\)|insufficient|underfunded/i.test(msg)) throw new DonorAccountError(NOT_ENOUGH);
    if (/Error\(Contract, #13\)|trustline/i.test(msg)) throw new DonorAccountError(NO_TRUSTLINE);
    throw e;
  }
}

/** The signed transaction is not a donation to this program. */
export class NotADonationError extends Error {}

export type ParsedDonation = { tx: Transaction; from: string; amountUsdc: number; commitment?: bigint };

const contractOf = (a: xdr.ScAddress) => {
  try {
    return Address.fromScAddress(a).toString();
  } catch {
    throw new NotADonationError("Malformed contract call");
  }
};

/**
 * Checks that `signedXdr` is exactly one InvokeHostFunction of this program's donation shape, so the submit route
 * relays donations only and never arbitrary transactions:
 *   version 1: USDC SAC `transfer(source, escrow, amount)`;
 *   version 2: `donate(program, source, amount, commitment)` on the program's registry, whose auth covers only
 *   donate and its nested USDC transfer.
 */
export function parseDonationTx(signedXdr: string, program: DonationProgram): ParsedDonation {
  let parsed: Transaction | FeeBumpTransaction;
  try {
    parsed = TransactionBuilder.fromXdr(signedXdr, publicConfig.networkPassphrase);
  } catch {
    throw new NotADonationError("signedXdr is not a Stellar transaction for this network");
  }
  if (parsed instanceof FeeBumpTransaction) throw new NotADonationError("Fee-bump transactions are not accepted");
  const tx = parsed;
  if (tx.operations.length !== 1 || tx.operations[0].type !== "invokeHostFunction") {
    throw new NotADonationError("Expected exactly one contract call");
  }
  const op = tx.operations[0];
  if (op.source && op.source !== tx.source) throw new NotADonationError("The operation must use the transaction source");
  const fn = op.func;
  if (fn.type !== "hostFunctionTypeInvokeContract") throw new NotADonationError("Expected a contract call");
  const call = fn.invokeContract;
  const contract = contractOf(call.contractAddress);
  const method = call.functionName.toString();
  const args = call.args;

  if (program.version === 2) {
    if (contract !== programRegistryId(program) || method !== "donate") {
      throw new NotADonationError("Only donations through this program's registry are accepted");
    }
    if (args.length !== 4 || args[0].type !== "scvSymbol" || args[2].type !== "scvI128" || args[3].type !== "scvU256") {
      throw new NotADonationError("Malformed donation");
    }
    let programId: string, from: string, units: bigint, commitment: bigint;
    try {
      programId = String(scValToNative(args[0]));
      from = String(scValToNative(args[1]));
      units = BigInt(scValToNative(args[2]));
      commitment = BigInt(scValToNative(args[3]));
    } catch {
      throw new NotADonationError("Malformed donation");
    }
    if (programId !== program.id) throw new NotADonationError("This donation is for another program");
    if (from !== tx.source) throw new NotADonationError("The donor must be the transaction source");
    if (units < MIN_DONATION_UNITS) throw new NotADonationError(BELOW_MIN);
    if (commitment >= FIELD_P) throw new NotADonationError("The commitment is not a field element");
    for (const entry of op.auth ?? []) assertDonateAuth(entry, call);
    return { tx, from, amountUsdc: fromUnits(units), commitment };
  }

  if (contract !== publicConfig.usdcContractId || method !== "transfer") {
    throw new NotADonationError("Only USDC transfers into a program escrow are accepted");
  }
  if (args.length !== 3 || args[2].type !== "scvI128") throw new NotADonationError("Malformed USDC transfer");
  let from: string, to: string, units: bigint;
  try {
    from = String(scValToNative(args[0]));
    to = String(scValToNative(args[1]));
    units = BigInt(scValToNative(args[2]));
  } catch {
    throw new NotADonationError("Malformed USDC transfer");
  }
  if (from !== tx.source) throw new NotADonationError("The donor must be the transaction source");
  if (to !== program.escrowContractId) throw new NotADonationError("This transfer does not go to this program's escrow");
  if (units <= BigInt(0)) throw new NotADonationError("The amount must be positive");
  return { tx, from, amountUsdc: fromUnits(units) };
}

/** An auth entry may only authorize this exact donate call, with at most the nested USDC transfer under it. */
function assertDonateAuth(entry: xdr.SorobanAuthorizationEntry, call: xdr.InvokeContractArgs) {
  const root = entry.rootInvocation;
  const fn = root.function;
  if (fn.type !== "sorobanAuthorizedFunctionTypeContractFn" || !fn.contractFn.equals(call)) {
    throw new NotADonationError("The signature authorizes something other than this donation");
  }
  for (const sub of root.subInvocations) {
    const s = sub.function;
    if (
      s.type !== "sorobanAuthorizedFunctionTypeContractFn" ||
      contractOf(s.contractFn.contractAddress) !== publicConfig.usdcContractId ||
      s.contractFn.functionName.toString() !== "transfer" ||
      sub.subInvocations.length > 0
    ) {
      throw new NotADonationError("The signature authorizes something other than this donation");
    }
  }
}
