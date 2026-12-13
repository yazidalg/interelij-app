import "server-only";
import { publicConfig } from "@/lib/config";
import { isTestEnv } from "./env";

// Live rupiah per USDC, for showing rupiah amounts and setting a new program's stage sizes. It is a market price
// (CoinGecko's USDC/IDR, else open.er-api's USD/IDR), never an oracle reading: Reflector has no IDR feed (spike 05),
// and payouts still use the payout provider's own quote. Cached for 5 minutes per server instance. When both
// sources fail (or under tests) the indicative NEXT_PUBLIC_IDR_PER_USDC is used and labelled as such.

export type IdrRate = { idrPerUsdc: number; source: "coingecko" | "er-api" | "indicative"; at: string };

const TTL_MS = 5 * 60_000;
let cached: { value: IdrRate; until: number } | null = null;

async function json(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

/** Plausible rupiah per dollar: rejects zeros and garbage rather than pricing a program with them. */
const sane = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 5_000 && n < 100_000;

async function fetchRate(): Promise<IdrRate> {
  try {
    const j = (await json("https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=idr&include_last_updated_at=true")) as {
      "usd-coin"?: { idr?: number; last_updated_at?: number };
    };
    const c = j["usd-coin"];
    if (sane(c?.idr)) return { idrPerUsdc: c.idr, source: "coingecko", at: new Date((c.last_updated_at ?? Date.now() / 1000) * 1000).toISOString() };
  } catch (e) {
    console.error("CoinGecko USDC/IDR read failed", e);
  }
  try {
    const j = (await json("https://open.er-api.com/v6/latest/USD")) as { rates?: { IDR?: number }; time_last_update_unix?: number };
    if (sane(j.rates?.IDR)) {
      return { idrPerUsdc: j.rates.IDR, source: "er-api", at: new Date((j.time_last_update_unix ?? Date.now() / 1000) * 1000).toISOString() };
    }
  } catch (e) {
    console.error("open.er-api USD/IDR read failed", e);
  }
  return indicative();
}

const indicative = (): IdrRate => ({ idrPerUsdc: publicConfig.idrPerUsdc, source: "indicative", at: new Date().toISOString() });

export async function getIdrRate(now = Date.now()): Promise<IdrRate> {
  if (isTestEnv() && process.env.IJ_LIVE_RATE !== "1") return indicative();
  if (cached && cached.until > now) return cached.value;
  const value = await fetchRate();
  // A failed read is retried after a minute instead of holding the fallback for the full TTL.
  cached = { value, until: now + (value.source === "indicative" ? 60_000 : TTL_MS) };
  return value;
}
