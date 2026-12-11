import "server-only";
import { Address, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { serverEnv } from "./env";
import { fromUnits, readContract } from "./stellar";

// Trustless Work V2 REST client (multi-release). Quirks found in spike 03 (docs/SPIKES.md):
// `trustline` is an object with the issuer G-address, list queries use `key[]=`, milestoneIndex is 0-based.

export class TrustlessWorkError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) {
    super(message);
  }
}

async function tw<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(serverEnv("TRUSTLESS_WORK_API_URL") + path, {
    method,
    headers: { "x-api-key": serverEnv("TRUSTLESS_WORK_API_KEY"), "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json as { message?: string }).message ?? res.statusText;
    throw new TrustlessWorkError(`Trustless Work ${method} ${path}: ${msg}`, res.status, json);
  }
  return json as T;
}

export type MultiReleaseInit = {
  engagementId: string;
  title: string;
  description: string;
  approver: string;
  releaseSigner: string;
  milestones: { description: string; amount: number; receiver: string }[];
};

/** Deploys a multi-release escrow, signed and paid by `signer`. Returns the contract id and tx hash. */
export async function deployMultiRelease(init: MultiReleaseInit, signer: Keypair) {
  const { unsignedTransaction } = await tw<{ unsignedTransaction: string }>("POST", "/deployer/multi-release", {
    signer: signer.publicKey(),
    engagementId: init.engagementId,
    title: init.title,
    description: init.description,
    platformFee: 0,
    roles: {
      approver: init.approver,
      serviceProvider: init.releaseSigner,
      platformAddress: init.releaseSigner,
      releaseSigner: init.releaseSigner,
      disputeResolver: init.releaseSigner,
    },
    milestones: init.milestones,
    trustline: { symbol: "USDC", address: publicConfig.usdcIssuer },
  });
  const tx = TransactionBuilder.fromXdr(unsignedTransaction, publicConfig.networkPassphrase);
  tx.sign(signer);
  const sent = await tw<{ status: string; contractId?: string }>("POST", "/helper/send-transaction", { signedXdr: tx.toXdr() });
  if (!sent.contractId) throw new TrustlessWorkError("Trustless Work did not return a contract id", 502, sent);
  return { contractId: sent.contractId, txHash: Buffer.from(tx.hash()).toString("hex") };
}

async function signAndSend(unsignedXdr: string, signer: Keypair) {
  const tx = TransactionBuilder.fromXdr(unsignedXdr, publicConfig.networkPassphrase);
  tx.sign(signer);
  await sendSignedXdr(tx.toXdr());
  return Buffer.from(tx.hash()).toString("hex");
}

/** Submits a fully signed XDR through Trustless Work (it also updates TW's indexer). Returns the tx hash. */
export async function sendSignedXdr(signedXdr: string): Promise<string> {
  await tw("POST", "/helper/send-transaction", { signedXdr });
  return Buffer.from(TransactionBuilder.fromXdr(signedXdr, publicConfig.networkPassphrase).hash()).toString("hex");
}

/** Records the stage request on the milestone: status + evidence (invoice URL), signed by the service provider. */
export async function changeMilestoneStatus(contractId: string, index: number, status: string, evidence: string, serviceProvider: Keypair) {
  const { unsignedTransaction } = await tw<{ unsignedTransaction: string }>("POST", "/escrow/multi-release/change-milestone-status", {
    contractId,
    milestoneIndex: String(index),
    newStatus: status,
    newEvidence: evidence,
    serviceProvider: serviceProvider.publicKey(),
  });
  return signAndSend(unsignedTransaction, serviceProvider);
}

/** Unsigned approve-milestone XDR. Its source is the approver (2-of-3 multisig) account, so stewards sign it. */
export async function buildApproveXdr(contractId: string, index: number, approver: string): Promise<string> {
  const { unsignedTransaction } = await tw<{ unsignedTransaction: string }>("POST", "/escrow/multi-release/approve-milestone", {
    contractId,
    milestoneIndex: String(index),
    approver,
  });
  return unsignedTransaction;
}

export async function releaseMilestone(contractId: string, index: number, releaseSigner: Keypair) {
  const { unsignedTransaction } = await tw<{ unsignedTransaction: string }>("POST", "/escrow/multi-release/release-milestone-funds", {
    contractId,
    milestoneIndex: String(index),
    releaseSigner: releaseSigner.publicKey(),
  });
  return signAndSend(unsignedTransaction, releaseSigner);
}

export type EscrowMilestone = {
  description: string;
  amount: number;
  receiver: string;
  status?: string;
  flags?: { approved?: boolean; released?: boolean; disputed?: boolean; resolved?: boolean };
};
export type EscrowView = { contractId: string; balance: number; milestones: EscrowMilestone[] };

/**
 * Reads the escrow straight from its contract (`get_escrow`) and its USDC balance from the SAC. TW's helper
 * view lags for transactions not sent through TW (our multisig approvals go via Stellar RPC).
 */
export async function getEscrow(contractId: string): Promise<EscrowView> {
  type Raw = { milestones: { description: string; amount: bigint; receiver: string; status: string; flags: EscrowMilestone["flags"] }[] };
  const [raw, balance] = await Promise.all([
    readContract(contractId, "get_escrow", []) as Promise<Raw>,
    readContract(publicConfig.usdcContractId, "balance", [new Address(contractId).toScVal()]) as Promise<bigint>,
  ]);
  return {
    contractId,
    balance: fromUnits(balance),
    milestones: raw.milestones.map((m) => ({ ...m, amount: fromUnits(m.amount) })),
  };
}
