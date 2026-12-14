import "server-only";
import { COUNTRIES, countryForCurrency, type Currency } from "@/lib/asean";
import { publicConfig } from "@/lib/config";
import { isTestEnv } from "./env";

// Live local currency per USDC for every ASEAN currency, for showing local amounts, setting a new program's stage
// sizes and quoting top-ups. It is a market price (CoinGecko's USDC/<currency>, else open.er-api's USD/<currency>),
// never an oracle reading: Reflector has no ASEAN fiat feeds (spike 05), and payouts still use the payout
// provider's own quote. Cached for 5 minutes per server instance and currency. When both sources fail (or under
// tests) the country's indicative rate is used and labelled as such; NEXT_PUBLIC_IDR_PER_USDC overrides rupiah's.

export type RateSource = "coingecko" | "er-api" | "indicative";
export type FiatRate = { currency: Currency; perUsdc: number; source: RateSource; at: string };

const TTL_MS = 5 * 60_000;
const cached = new Map<Currency, { value: FiatRate; until: number }>();

/** CoinGecko quotes USDC in these; the rest (BND, KHR, LAK) come from open.er-api. */
const COINGECKO = ["IDR", "MYR", "SGD", "PHP", "THB", "VND", "MMK"] satisfies Currency[];

async function json(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

const indicativeOf = (currency: Currency) =>
  currency === "IDR" ? publicConfig.idrPerUsdc : countryForCurrency(currency)!.indicativePerUsdc;

/** Plausible rate: within 0.4x to 2.5x of the indicative one. Rejects zeros and garbage rather than pricing a program with them. */
const sane = (currency: Currency, n: unknown): n is number => {
  const base = indicativeOf(currency);
  return typeof n === "number" && Number.isFinite(n) && n > base * 0.4 && n < base * 2.5;
};

const remember = (value: FiatRate, now: number) =>
  // A failed read is retried after a minute instead of holding the fallback for the full TTL.
  cached.set(value.currency, { value, until: now + (value.source === "indicative" ? 60_000 : TTL_MS) });

/** One request per source fills every currency it knows; the next source is asked only if `want` is still missing. */
async function fetchRate(want: Currency, now: number): Promise<FiatRate> {
  try {
    const vs = COINGECKO.map((c) => c.toLowerCase()).join(",");
    const j = (await json(`https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=${vs}&include_last_updated_at=true`)) as {
      "usd-coin"?: Record<string, number | undefined> & { last_updated_at?: number };
    };
    const c = j["usd-coin"];
    const at = new Date((c?.last_updated_at ?? now / 1000) * 1000).toISOString();
    for (const currency of COINGECKO) {
      const n = c?.[currency.toLowerCase()];
      if (sane(currency, n)) remember({ currency, perUsdc: n, source: "coingecko", at }, now);
    }
    const hit = cached.get(want);
    if (hit && hit.value.source === "coingecko" && hit.until > now) return hit.value;
  } catch (e) {
    console.error(`CoinGecko USDC/${want} read failed`, e);
  }
  try {
    const j = (await json("https://open.er-api.com/v6/latest/USD")) as { rates?: Record<string, number | undefined>; time_last_update_unix?: number };
    const at = new Date((j.time_last_update_unix ?? now / 1000) * 1000).toISOString();
    let found: FiatRate | null = null;
    for (const { currency } of COUNTRIES) {
      const n = j.rates?.[currency];
      if (!sane(currency, n)) continue;
      const value: FiatRate = { currency, perUsdc: n, source: "er-api", at };
      // Never replace a fresher CoinGecko reading with the daily USD rate.
      if (cached.get(currency)?.value.source !== "coingecko" || cached.get(currency)!.until <= now) remember(value, now);
      if (currency === want) found = value;
    }
    if (found) return found;
  } catch (e) {
    console.error(`open.er-api USD/${want} read failed`, e);
  }
  const value = indicative(want);
  remember(value, now);
  return value;
}

const indicative = (currency: Currency): FiatRate => ({ currency, perUsdc: indicativeOf(currency), source: "indicative", at: new Date().toISOString() });

export async function getFiatRate(currency: Currency, now = Date.now()): Promise<FiatRate> {
  if (isTestEnv() && process.env.IJ_LIVE_RATE !== "1") return indicative(currency);
  const hit = cached.get(currency);
  if (hit && hit.until > now) return hit.value;
  return fetchRate(currency, now);
}
