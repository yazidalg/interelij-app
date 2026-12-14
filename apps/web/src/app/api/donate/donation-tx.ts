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
  type Transaction,
} from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { fromUnits, toUnits } from "@/lib/server/stellar";

// Donations paid from the donor's own Stellar account (Freighter or any wallet): the server builds the USDC
// transfer into the escrow, the wallet signs it, and the server submits it. The donor is the transaction source
// and pays the XLM fee; nothing here signs with a server key.

/** A reason the donor's account cannot pay this donation; the message is shown to the donor as is. */
export class DonorAccountError extends Error {}

const NO_ACCOUNT =
  "This Stellar account does not exist on testnet yet. Fund it with test XLM first (for example with Friendbot in Freighter).";
const NO_TRUSTLINE = "This account has no USDC trustline. Add USDC (Circle, testnet) as an asset in your wallet, then try again.";
const NOT_ENOUGH = "Not enough USDC in your wallet for this amount. Get test USDC or lower the amount.";

/** Builds and simulates the USDC SAC transfer(from, escrow, amount) with `from` as source; returns unsigned XDR. */
export async function buildDonationTx(from: string, escrowContractId: string, amountUsdc: number): Promise<string> {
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

  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: publicConfig.networkPassphrase })
    .setTimeout(300) // time for the donor to read and approve in the wallet
    .addOperation(
      new Contract(publicConfig.usdcContractId).call(
        "transfer",
        new Address(from).toScVal(),
        new Address(escrowContractId).toScVal(),
        nativeToScVal(toUnits(amountUsdc), { type: "i128" }),
      ),
    )
    .build();
  try {
    const prepared = await new rpc.Server(publicConfig.rpcUrl).prepareTransaction(tx);
    return prepared.toXDR();
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    // USDC Stellar Asset Contract: #10 balance too low, #13 trustline missing.
    if (/Error\(Contract, #10\)|insufficient|underfunded/i.test(msg)) throw new DonorAccountError(NOT_ENOUGH);
    if (/Error\(Contract, #13\)|trustline/i.test(msg)) throw new DonorAccountError(NO_TRUSTLINE);
    throw e;
  }
}

/** The signed transaction is not a single USDC transfer from its source into this escrow. */
export class NotADonationError extends Error {}

/**
 * Checks that `signedXdr` is exactly one InvokeHostFunction calling the USDC SAC `transfer(source, escrow, amount)`,
 * so the submit route relays donations only and never arbitrary transactions.
 */
export function parseDonationTx(signedXdr: string, escrowContractId: string): { tx: Transaction; from: string; amountUsdc: number } {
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
  let contract: string;
  try {
    contract = Address.fromScAddress(call.contractAddress).toString();
  } catch {
    throw new NotADonationError("Malformed contract call");
  }
  if (contract !== publicConfig.usdcContractId || call.functionName.toString() !== "transfer") {
    throw new NotADonationError("Only USDC transfers into a program escrow are accepted");
  }
  const args = call.args;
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
  if (to !== escrowContractId) throw new NotADonationError("This transfer does not go to this program's escrow");
  if (units <= BigInt(0)) throw new NotADonationError("The amount must be positive");
  return { tx, from, amountUsdc: fromUnits(units) };
}
