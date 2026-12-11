import "server-only";
import {
  Address,
  BASE_FEE,
  Contract,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";

const horizon = () => new Horizon.Server(publicConfig.horizonUrl);
const soroban = () => new rpc.Server(publicConfig.rpcUrl);
const USDC_DECIMALS = 7;

/**
 * Creates the escrow's approver: a classic account with the stewards as signers (weight 1),
 * master key weight 0 and every threshold = approvalsTarget, so Stellar enforces M of N (spike 03).
 * The funder pays the reserve and fees; the generated master key is discarded after this tx.
 */
export async function createApproverAccount(stewards: string[], approvalsTarget: number, funder: Keypair) {
  const approver = Keypair.random();
  const source = await horizon().loadAccount(funder.publicKey());
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: publicConfig.networkPassphrase })
    .setTimeout(60)
    // 1 XLM base + 0.5 per signer, plus headroom for approval fees (the approver is the approval tx source).
    .addOperation(Operation.createAccount({ destination: approver.publicKey(), startingBalance: "5" }));
  for (const s of stewards) {
    tx.addOperation(Operation.setOptions({ source: approver.publicKey(), signer: { ed25519PublicKey: s, weight: 1 } }));
  }
  tx.addOperation(
    Operation.setOptions({
      source: approver.publicKey(),
      masterWeight: 0,
      lowThreshold: approvalsTarget,
      medThreshold: approvalsTarget,
      highThreshold: approvalsTarget,
    }),
  );
  const built = tx.build();
  built.sign(funder, approver);
  const res = await horizon().submitTransaction(built);
  return { publicKey: approver.publicKey(), txHash: res.hash };
}

export type TokenTransfer = { from: string; to: string; amount: bigint };

/** Pulls SAC `transfer` events emitted by `tokenContract` out of a transaction's contract events. */
export function extractTransfers(events: xdr.ContractEvent[][], tokenContract: string): TokenTransfer[] {
  const out: TokenTransfer[] = [];
  for (const ev of events.flat()) {
    if (!ev.contractId || Address.contract(ev.contractId.toXdrObject()).toString() !== tokenContract) continue;
    const { topics: rawTopics, data: rawData } = ev.body.v0;
    const topics = rawTopics.map((t) => scValToNative(t));
    if (topics[0] !== "transfer" || topics.length < 3) continue;
    const data = scValToNative(rawData);
    // Protocol 23+ may emit { amount, to_muxed_id } instead of a bare i128.
    const amount = typeof data === "bigint" ? data : BigInt(data?.amount ?? 0);
    out.push({ from: String(topics[1]), to: String(topics[2]), amount });
  }
  return out;
}

export const toUnits = (amount: number) => BigInt(Math.round(amount * 10 ** USDC_DECIMALS));
export const fromUnits = (units: bigint) => Number(units) / 10 ** USDC_DECIMALS;

export class DonationVerifyError extends Error {}

/** Confirms `txHash` succeeded and moved testnet USDC into `escrowContractId`. Returns the USDC amount. */
export async function verifyUsdcDeposit(txHash: string, escrowContractId: string): Promise<{ amountUsdc: number; from: string }> {
  const res = await soroban().getTransaction(txHash);
  if (res.status === rpc.Api.GetTransactionStatus.NOT_FOUND) throw new DonationVerifyError("Transaction not found yet");
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new DonationVerifyError("Transaction failed on chain");
  const transfers = extractTransfers(res.events?.contractEventsXdr ?? [], publicConfig.usdcContractId).filter(
    (t) => t.to === escrowContractId,
  );
  const total = transfers.reduce((s, t) => s + t.amount, BigInt(0));
  if (total <= BigInt(0)) throw new DonationVerifyError("Transaction did not send USDC to this program's escrow");
  return { amountUsdc: fromUnits(total), from: transfers[0].from };
}

/** Demo faucet: sends testnet USDC via the SAC, so C-address smart wallets can receive it without a trustline. */
export async function sendUsdc(from: Keypair, to: string, amount: number): Promise<string> {
  const server = soroban();
  const account = await server.getAccount(from.publicKey());
  const usdc = new Contract(publicConfig.usdcContractId);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: publicConfig.networkPassphrase })
    .setTimeout(60)
    .addOperation(
      usdc.call(
        "transfer",
        new Address(from.publicKey()).toScVal(),
        new Address(to).toScVal(),
        nativeToScVal(toUnits(amount), { type: "i128" }),
      ),
    )
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(from);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Faucet transfer rejected by RPC");
  const final = await server.pollTransaction(sent.hash, { attempts: 20 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Faucet transfer ${final.status}`);
  return sent.hash;
}
