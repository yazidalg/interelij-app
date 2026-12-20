import "server-only";
import { BASE_FEE, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import { hexToBytes, type Hex } from "viem";
import { CCTP_STELLAR, chainByDomain, decodeCctpMessage, messageProblem, mintedUnits, type CctpMessage } from "@/lib/cctp";
import { publicConfig } from "@/lib/config";
import { getCctpStore, type CctpTransfer } from "./cctp-store";
import { optionalEnv, serverEnv } from "./env";
import { extractTransfers } from "./stellar";
import { getStore } from "./store";

// Server half of "Give from another chain": fetch Circle's attestation from Iris, check the message, and submit
// CctpForwarder.mint_and_forward on Stellar paid by the release signer, so the donor needs no XLM.
// Circle's Forwarding Service does not cover transfers into Stellar (docs/SPIKES.md R2), so this backend relays.

export const irisUrl = () => (optionalEnv("CCTP_IRIS_API_URL") ?? "https://iris-api-sandbox.circle.com").replace(/\/$/, "");

export type IrisMessage = { status: string; message: string; attestation: string; eventNonce?: string };

/** Iris messages for a burn tx, or [] while Iris has not seen it (404). */
export async function fetchIrisMessages(sourceDomain: number, txHash: string, fetchImpl: typeof fetch = fetch): Promise<IrisMessage[]> {
  const res = await fetchImpl(`${irisUrl()}/v2/messages/${sourceDomain}?transactionHash=${txHash}`, { cache: "no-store" }).catch((e) => {
    // DNS, TLS (some ISPs intercept *.circle.com) or a timeout: retried on the next poll.
    throw new IrisError(`Iris unreachable: ${e instanceof Error ? (e.cause as { code?: string } | undefined)?.code ?? e.message : e}`);
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new IrisError(`Iris answered ${res.status}`);
  const body = (await res.json()) as { messages?: IrisMessage[] };
  return body.messages ?? [];
}

/** Circle's minimum fee for a fast burn from `sourceDomain` into Stellar, in basis points; null if unavailable. */
export async function fetchFastFeeBps(sourceDomain: number, fetchImpl: typeof fetch = fetch): Promise<number | null> {
  const res = await fetchImpl(`${irisUrl()}/v2/burn/USDC/fees/${sourceDomain}/27`, { cache: "no-store" });
  if (!res.ok) return null;
  const body = (await res.json()) as { finalityThreshold: number; minimumFee: number }[];
  const fast = Array.isArray(body) ? body.find((f) => f.finalityThreshold === 1000) : undefined;
  return typeof fast?.minimumFee === "number" ? fast.minimumFee : null;
}

export class IrisError extends Error {}
/** The burn must not be relayed (wrong chain, recipient, token, ...). Final. */
export class CctpRejectedError extends Error {}

/** Contract error codes we act on (circlefin/stellar-cctp message-transmitter-v2 and cctp-forwarder). */
const NONCE_ALREADY_USED = 6908;

export class AlreadyMintedError extends Error {}

/** Submits mint_and_forward, fee paid by `payer`. Retries on txBadSeq: other routes use the same key. */
export async function submitMintAndForward(message: Hex, attestation: Hex, payer: Keypair): Promise<string> {
  const server = new rpc.Server(publicConfig.rpcUrl);
  const op = new Contract(CCTP_STELLAR.forwarder).call(
    "mint_and_forward",
    nativeToScVal(Buffer.from(hexToBytes(message))),
    nativeToScVal(Buffer.from(hexToBytes(attestation))),
  );
  for (let attempt = 0; ; attempt++) {
    const account = await server.getAccount(payer.publicKey());
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: publicConfig.networkPassphrase })
      .setTimeout(60)
      .addOperation(op)
      .build();
    let prepared;
    try {
      prepared = await server.prepareTransaction(tx);
    } catch (e) {
      if (String(e instanceof Error ? e.message : e).includes(`Error(Contract, #${NONCE_ALREADY_USED})`)) throw new AlreadyMintedError("Already minted");
      throw e;
    }
    prepared.sign(payer);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") {
      const code = JSON.stringify(sent.errorResult?.toXdrObject() ?? {}, (_, v) => (typeof v === "bigint" ? String(v) : v)).match(/tx[A-Z][A-Za-z]+/)?.[0];
      if (code === "txBadSeq" && attempt < 3) continue;
      throw new Error(`mint_and_forward rejected: ${code ?? "unknown"}`);
    }
    const final = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`mint_and_forward ${final.status}`);
    return sent.hash;
  }
}

export type RelayDeps = {
  fetchMessages: (sourceDomain: number, txHash: string) => Promise<IrisMessage[]>;
  submitMint: (message: Hex, attestation: Hex) => Promise<string>;
};
const defaultDeps = (): RelayDeps => ({
  fetchMessages: (d, h) => fetchIrisMessages(d, h),
  submitMint: (m, a) => submitMintAndForward(m, a, Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"))),
});

/** What the UI needs; USDC as a decimal string of 7-decimal units (bigint), never a float. */
export const publicTransfer = (t: CctpTransfer) => ({
  burnTxHash: t.burnTxHash,
  sourceDomain: t.sourceDomain,
  recipient: t.recipient,
  status: t.status,
  mintedUnits: t.mintedUnits,
  mintTxHash: t.mintTxHash,
  error: t.error,
});

const inFlight = new Set<string>();

/**
 * One relay step for a burn, safe to call repeatedly (the UI polls it): records the burn, returns "attesting" until
 * Iris has the attestation, then checks the message and mints once. Idempotent per burn tx.
 */
export async function relayBurn(
  input: { sourceDomain: number; burnTxHash: string; recipient: string },
  deps: RelayDeps = defaultDeps(),
): Promise<CctpTransfer> {
  const store = getCctpStore();
  const burnTxHash = input.burnTxHash.toLowerCase();
  const now = new Date().toISOString();
  const row = await store.insert({
    burnTxHash, sourceDomain: input.sourceDomain, recipient: input.recipient, mintedUnits: null, status: "attesting",
    mintTxHash: null, donationTxHash: null, error: null, createdAt: now, updatedAt: now,
  });
  if (row.recipient !== input.recipient || row.sourceDomain !== input.sourceDomain) {
    throw new CctpRejectedError("This burn is already registered for another wallet or chain");
  }
  if (row.status === "minted" || row.status === "failed" || inFlight.has(burnTxHash)) return row;

  const messages = await deps.fetchMessages(input.sourceDomain, burnTxHash);
  const ready = messages.filter((m) => m.status === "complete" && /^0x[0-9a-f]+$/i.test(m.attestation) && /^0x[0-9a-f]+$/i.test(m.message));
  if (ready.length === 0) return row;

  // A tx may burn more than once; relay the burn into this recipient. Every other check must pass too.
  let chosen: { iris: IrisMessage; decoded: CctpMessage } | null = null;
  let problem = "Iris returned no CCTP burn message";
  for (const iris of ready) {
    try {
      const decoded = decodeCctpMessage(iris.message as Hex);
      const p = messageProblem(decoded, input);
      if (!p) {
        chosen = { iris, decoded };
        break;
      }
      problem = p;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  if (!chosen) {
    await store.update(burnTxHash, { status: "failed", error: problem });
    throw new CctpRejectedError(problem);
  }

  const units = mintedUnits(chosen.decoded).toString();
  inFlight.add(burnTxHash);
  try {
    await store.update(burnTxHash, { status: "minting", mintedUnits: units, error: null });
    const mintTxHash = await deps.submitMint(chosen.iris.message as Hex, chosen.iris.attestation as Hex);
    return (await store.update(burnTxHash, { status: "minted", mintTxHash }))!;
  } catch (e) {
    if (e instanceof AlreadyMintedError) {
      // Someone (an earlier attempt that timed out, or anyone else: the call is public) already relayed it.
      return (await store.update(burnTxHash, { status: "minted", error: "Minted by an earlier relay" }))!;
    }
    // Transient (RPC, fees, sequence): back to attesting so the next poll retries.
    console.error("cctp mint failed", e);
    await store.update(burnTxHash, { status: "attesting", error: "Mint on Stellar failed; retrying" });
    throw e;
  } finally {
    inFlight.delete(burnTxHash);
  }
}

/** USDC senders in a Stellar tx (SAC transfer events), read from RPC. */
async function usdcSendersOf(txHash: string): Promise<string[]> {
  const res = await new rpc.Server(publicConfig.rpcUrl).getTransaction(txHash);
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new CctpRejectedError("Donation transaction not found on Stellar");
  return extractTransfers(res.events?.contractEventsXdr ?? [], publicConfig.usdcContractId).map((t) => t.from);
}

/**
 * Links a minted cross-chain gift to the donation that gave it, so the receipt shows both chains. The donation must
 * be recorded and its tx must move USDC out of the burn's recipient wallet.
 */
export async function linkDonation(
  burnTxHash: string,
  donationTxHash: string,
  sendersOf: (txHash: string) => Promise<string[]> = usdcSendersOf,
): Promise<CctpTransfer> {
  const store = getCctpStore();
  const t = await store.get(burnTxHash);
  if (!t || t.status !== "minted") throw new CctpRejectedError("This cross-chain transfer has not been minted on Stellar");
  if (t.donationTxHash === donationTxHash) return t;
  if (t.donationTxHash) throw new CctpRejectedError("This cross-chain transfer is already linked to another donation");
  if (!(await getStore().getDonationByTx(donationTxHash))) throw new CctpRejectedError("Donation not recorded");
  if (!(await sendersOf(donationTxHash)).includes(t.recipient)) {
    throw new CctpRejectedError("That donation was not paid from the wallet the transfer minted to");
  }
  return (await store.update(burnTxHash, { donationTxHash }))!;
}

/** The cross-chain leg of a donation, for its receipt; null for a donation made on Stellar only. */
export async function crossChainOf(donationTxHash: string) {
  const t = await getCctpStore().getByDonation(donationTxHash).catch(() => null);
  if (!t) return null;
  const chain = chainByDomain(t.sourceDomain);
  return {
    sourceChain: chain?.name ?? `CCTP domain ${t.sourceDomain}`,
    burnTxHash: t.burnTxHash,
    burnTxUrl: chain ? `${chain.explorer}/tx/${t.burnTxHash}` : null,
    mintTxHash: t.mintTxHash,
  };
}
