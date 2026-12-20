// The multi-oracle price guard's result, as stored with a payout and shown on the stage page.
// The guard runs on chain (contracts/contracts/price-guard); src/lib/server/price-guard.ts reads it.
// Prices stay integers (strings, `decimals` places) so nothing is rounded through a float before display.

export type GuardVerdict = "ok" | "too_few_fresh" | "disagree" | "off_peg";

export type GuardSource = {
  /** "Reflector" for SEP-40, "RedStone" for the RedStone adapter. */
  name: string;
  contractId: string;
  /** False when the oracle call failed or returned no price. */
  available: boolean;
  /** Integer price at `PriceGuardRecord.decimals`. "0" when not available. */
  price: string;
  /** Oracle data time (ISO), null when not available. */
  timestamp: string | null;
  ageSeconds: number;
  /** This source's freshness limit; see docs/SPIKES.md "09 Price guard" for why they differ. */
  maxAgeSeconds: number;
  fresh: boolean;
};

export type PriceGuardRecord = {
  contractId: string;
  asset: string;
  verdict: GuardVerdict;
  /** Median of the fresh readings, integer at `decimals`. "0" when there is none. */
  median: string;
  decimals: number;
  freshCount: number;
  maxSpreadBps: number;
  maxDepegBps: number;
  /** Ledger time the guard ran at (ISO). */
  checkedAt: string;
  sources: GuardSource[];
};

/** Integer price string at `decimals` places to a fixed-point string, truncated (never via a float). */
export function formatPrice(raw: string, decimals: number, places = 4): string {
  const v = BigInt(raw);
  const neg = v < BigInt(0);
  const abs = neg ? -v : v;
  const scale = BigInt(`1${"0".repeat(decimals)}`);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, "0").slice(0, places).padEnd(places, "0");
  return `${neg ? "-" : ""}${whole}${places > 0 ? `.${frac}` : ""}`;
}

/** "42 s", "13 min", "5.2 h". */
export function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  return `${(Math.floor(seconds / 360) / 10).toString()} h`;
}

/** English and Indonesian verdict text. */
export const VERDICT_TEXT: Record<GuardVerdict, [string, string]> = {
  ok: ["Passed: the oracles agree and USDC is on its peg", "Lolos: oracle sepakat dan USDC sesuai patokan"],
  too_few_fresh: ["Paused: fewer than 2 fresh oracle readings", "Ditahan: kurang dari 2 data oracle yang segar"],
  disagree: ["Paused: the oracles disagree by more than the limit", "Ditahan: selisih antar oracle melebihi batas"],
  off_peg: ["Paused: USDC is off its 1 USD peg", "Ditahan: USDC lepas dari patokan 1 USD"],
};
