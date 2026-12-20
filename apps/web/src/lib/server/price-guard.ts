import "server-only";
import { nativeToScVal } from "@stellar/stellar-sdk";
import type { PayoutRecord } from "@/lib/program";
import { formatAge, formatPrice, type GuardVerdict, type PriceGuardRecord } from "@/lib/price-guard";
import { optionalEnv } from "./env";
import { readContract } from "./stellar";

// Multi-oracle price guard, on chain (contracts/contracts/price-guard). Before a payout we simulate its
// `check("USDC")`: it reads Reflector (SEP-40, pushes every 5 min) and RedStone (pushes USDC every 12 h on
// testnet), drops readings older than each source's max age, needs 2 fresh readings, takes the median, and
// fails if a reading is more than 1% from the median or the median more than 2% from 1 USD.
// Per-source max ages (Reflector 15 min, RedStone 13 h) come from the measured cadence: docs/SPIKES.md "09".

/** Deployed on testnet Dec 20 2026 (docs/evidence/item-3.md). */
export const PRICE_GUARD_TESTNET = "CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP";

const contractId = () => optionalEnv("PRICE_GUARD_CONTRACT_ID") ?? PRICE_GUARD_TESTNET;

const VERDICTS: Record<string, GuardVerdict> = { Ok: "ok", TooFewFresh: "too_few_fresh", Disagree: "disagree", OffPeg: "off_peg" };
const SOURCE_NAMES: Record<string, string> = { Sep40: "Reflector", RedStone: "RedStone" };

/** A unit enum variant comes back from scValToNative as ["Name"]. */
const variant = (v: unknown) => String(Array.isArray(v) ? v[0] : v);
const iso = (seconds: bigint | number) => new Date(Number(seconds) * 1000).toISOString();

type RawReading = {
  kind: unknown; contract: string; available: boolean; price: bigint; timestamp: bigint; age: bigint; max_age: bigint; fresh: boolean;
};
type RawResult = {
  verdict: unknown; readings: RawReading[]; fresh_count: number; median: bigint; decimals: number; checked_at: bigint;
  max_spread_bps: number; max_depeg_bps: number;
};

/** The contract's `GuardResult` (after scValToNative) as a JSON-safe record. */
export function parseGuardResult(raw: unknown, id: string, asset = "USDC"): PriceGuardRecord {
  const r = raw as RawResult;
  const verdict = VERDICTS[variant(r?.verdict)];
  if (!verdict || !Array.isArray(r.readings)) throw new Error("Unexpected price guard result");
  return {
    contractId: id,
    asset,
    verdict,
    median: String(r.median),
    decimals: Number(r.decimals),
    freshCount: Number(r.fresh_count),
    maxSpreadBps: Number(r.max_spread_bps),
    maxDepegBps: Number(r.max_depeg_bps),
    checkedAt: iso(r.checked_at),
    sources: r.readings.map((s) => {
      const kind = variant(s.kind);
      return {
        name: SOURCE_NAMES[kind] ?? kind,
        contractId: s.contract,
        available: s.available,
        price: String(s.price),
        timestamp: s.available ? iso(s.timestamp) : null,
        ageSeconds: Number(s.age),
        maxAgeSeconds: Number(s.max_age),
        fresh: s.fresh,
      };
    }),
  };
}

/** Simulates `check(asset)` on the guard contract (read-only, free). Throws when the RPC or contract fails. */
export async function readPriceGuard(asset = "USDC"): Promise<PriceGuardRecord> {
  const id = contractId();
  return parseGuardResult(await readContract(id, "check", [nativeToScVal(asset, { type: "string" })]), id, asset);
}

/** Why the payout is paused, or null when the guard passed. A guard that could not be read also pauses. */
export function guardPauseReason(g: PriceGuardRecord | null): string | null {
  if (!g) return "Payout paused: the price guard could not be read, so the USDC price is unchecked.";
  if (g.verdict === "ok") return null;
  const each = g.sources
    .map((s) =>
      s.available
        ? `${s.name} ${formatPrice(s.price, g.decimals)} (${formatAge(s.ageSeconds)} old, ${s.fresh ? "fresh" : `stale, limit ${formatAge(s.maxAgeSeconds)}`})`
        : `${s.name} unavailable`,
    )
    .join("; ");
  const why = {
    too_few_fresh: `only ${g.freshCount} fresh oracle reading${g.freshCount === 1 ? "" : "s"}, 2 needed`,
    disagree: `the oracles are more than ${g.maxSpreadBps / 100}% apart`,
    off_peg: `the median USDC price ${formatPrice(g.median, g.decimals)} is more than ${g.maxDepegBps / 100}% off 1 USD`,
  }[g.verdict];
  return `Payout paused by the price guard: ${why} (${each}).`;
}

/** The Reflector reading inside the guard result, kept in the payout's original oracle fields. */
export function reflectorReading(g: PriceGuardRecord | null): PayoutRecord["oracle"] {
  const s = g?.sources.find((x) => x.name === "Reflector" && x.available);
  if (!g || !s?.timestamp) return null;
  // Display value only (the payout amounts never use it), so a float is fine here.
  return { usdcUsd: Number(formatPrice(s.price, g.decimals, 8)), timestamp: s.timestamp, contractId: s.contractId, stale: !s.fresh };
}
