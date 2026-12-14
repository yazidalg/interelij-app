import "server-only";
import { Keypair, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { countryOf } from "@/lib/asean";
import { publicConfig } from "@/lib/config";
import type { PayoutRecord, StageState } from "@/lib/program";
import { optionalEnv, serverEnv } from "./env";
import { getGaianClient, type GaianClient } from "./gaian";
import { readUsdcUsd, type OracleReading } from "./reflector";
import { StageError, loadProgramStage } from "./stages";
import { submitSignedXdr } from "./stellar";
import { getStore } from "./store";
import { releaseMilestone } from "./trustless-work";

// After 2 of 3 approve: release the milestone from escrow to the payout account (TW, signed by the backend's
// release signer), then pay the program's local currency out through Gaian (or its labelled mock outside Gaian's
// countries): quote, order, send USDC, verify, then poll (no webhooks).

/** Trustless Work keeps 0.3% of each release (observed in spike 03: 2 USDC released, 1.994 received). */
export const TW_FEE_BPS = 30;

/** Vendor QR for the payout. Sandbox test QR, stated openly; a real vendor QR per stage comes later. */
const payoutQr = () => optionalEnv("GAIAN_QR_STRING") ?? "sandbox-test-qr";

export async function releaseStage(programId: string, stage: number, client?: GaianClient): Promise<StageState> {
  const { program, state } = await loadProgramStage(programId, stage);
  const gaian = client ?? getGaianClient(program.country);
  if (!state || (state.status !== "approved" && state.status !== "released")) throw new StageError("Only an approved stage can be released");
  const store = getStore();
  let next = state;
  if (state.status === "approved") {
    const releaseTxHash = await releaseMilestone(program.escrowContractId, stage, Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET")));
    next = { ...state, status: "released", releaseTxHash, releasedAt: new Date().toISOString() };
    await store.saveStage(next);
  }
  if (!next.payout) {
    const s = program.stages[stage];
    const receivedUsdc = Math.floor(s.amountUsdc * (10_000 - TW_FEE_BPS)) / 10_000;
    next = { ...next, payout: await startPayout(gaian, program.country, s.amountFiat, receivedUsdc) };
    await store.saveStage(next);
  }
  return next;
}

/** Rate guard: a fresh Reflector reading more than 2% away from 1 USD means USDC is off its peg. */
export const MAX_DEPEG_BPS = 200;

/**
 * Refuses the payout while USDC is off its peg, so the stage is not paid out at a bad rate. The released
 * USDC stays in the payout account and a steward can retry. Only a fresh reading can block: a stale or
 * missing one is recorded and shown, since testnet Reflector lags and we only have a USD reference.
 */
export function assertUsdcPeg(oracle: OracleReading | null) {
  if (!oracle || oracle.stale) return;
  if (Math.abs(oracle.usdcUsd - 1) * 10_000 > MAX_DEPEG_BPS)
    throw new StageError(
      `Payout paused: Reflector shows USDC at ${oracle.usdcUsd.toFixed(4)} USD, more than ${MAX_DEPEG_BPS / 100}% off its peg. The USDC stays in the payout account; retry once it recovers.`,
      423,
    );
}

/**
 * Pays out up to `amountFiat` (in the program's currency), never spending more than the USDC this release
 * delivered: if the live rate makes the full amount cost more, it re-quotes for what the released USDC buys.
 */
async function startPayout(gaian: GaianClient, country: string, amountFiat: number, receivedUsdc: number): Promise<PayoutRecord> {
  const payout = Keypair.fromSecret(serverEnv("PAYOUT_ACCOUNT_SECRET"));
  // Oracle check before paying: record Reflector's USDC/USD next to the payout. A missing reading is recorded
  // as null rather than blocking the payout (there is no ASEAN fiat oracle to guard the local rate anyway).
  const oracle = await readUsdcUsd().catch((e) => {
    console.error("Reflector read failed", e);
    return null;
  });
  assertUsdcPeg(oracle);
  const ask = (fiatAmount: number) => gaian.quote({ qrString: payoutQr(), fiatAmount, country, fromAddress: payout.publicKey() });
  let quote = await ask(amountFiat);
  // Re-quoted amounts are whole units for currencies without cents, else rounded down to cents.
  const cents = countryOf(country)?.fiatDecimals === 2 ? 100 : 1;
  if (quote.settlementUsdc > receivedUsdc) quote = await ask(Math.floor(receivedUsdc * quote.exchangeRate * 0.999 * cents) / cents);
  // The quote lives 120 s, which is why approval happens in escrow first and this runs right after release.
  const order = await gaian.placeOrder(quote.quoteId);
  const tx = TransactionBuilder.fromXdr(order.encodedTransaction, publicConfig.networkPassphrase) as Transaction;
  if (tx.source !== payout.publicKey()) throw new Error("Payout order must be paid from the payout account");
  tx.sign(payout);
  const depositTxHash = await submitSignedXdr(tx.toXdr());
  await gaian.verify(order.orderId, depositTxHash);
  return {
    mock: gaian.mock,
    orderId: order.orderId,
    status: "processing",
    fiatAmount: quote.fiatAmount,
    fiatCurrency: quote.fiatCurrency,
    settlementUsdc: order.settlementUsdc,
    exchangeRate: quote.exchangeRate,
    depositTxHash,
    updatedAt: new Date().toISOString(),
    oracle,
  };
}

/** Polls the payout order and stores its latest status. Terminal statuses are not polled again. */
export async function refreshPayout(programId: string, stage: number, client?: GaianClient): Promise<StageState> {
  const { program, state } = await loadProgramStage(programId, stage);
  // A mock order is polled on the mock; a live one on Gaian.
  const gaian = client ?? getGaianClient(program.country, state?.payout?.mock);
  if (!state?.payout) throw new StageError("This stage has no payout yet");
  if (["completed", "success", "failed", "refunded", "expired", "cancelled"].includes(state.payout.status)) return state;
  const s = await gaian.status(state.payout.orderId);
  const next: StageState = {
    ...state,
    payout: {
      ...state.payout,
      status: s.status,
      fiatAmount: s.fiatAmount ?? state.payout.fiatAmount,
      exchangeRate: s.exchangeRate ?? state.payout.exchangeRate,
      updatedAt: new Date().toISOString(),
    },
  };
  await getStore().saveStage(next);
  return next;
}
