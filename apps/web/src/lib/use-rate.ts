"use client";

import { useEffect, useState } from "react";
import type { Currency } from "@/lib/asean";

// The live local-currency rate (GET /api/rate?currency=…), shared by every component on the page per currency and
// refreshed every 5 minutes.

export type RateSource = "coingecko" | "er-api" | "indicative";
export type FiatRate = { currency: Currency; perUsdc: number; source: RateSource; at: string };

const current = new Map<Currency, { rate: FiatRate; at: number }>();
const inflight = new Map<Currency, Promise<FiatRate | null>>();

function load(currency: Currency): Promise<FiatRate | null> {
  const have = current.get(currency);
  if (have && Date.now() - have.at < 5 * 60_000) return Promise.resolve(have.rate);
  let p = inflight.get(currency);
  if (!p) {
    p = fetch(`/api/rate?currency=${currency}`)
      .then((r) => (r.ok ? (r.json() as Promise<FiatRate>) : null))
      .then((r) => {
        if (r) current.set(currency, { rate: r, at: Date.now() });
        return current.get(currency)?.rate ?? null;
      })
      .catch(() => current.get(currency)?.rate ?? null)
      .finally(() => inflight.delete(currency));
    inflight.set(currency, p);
  }
  return p;
}

export function useFiatRate(currency: Currency): FiatRate | null {
  const [rate, setRate] = useState<FiatRate | null>(current.get(currency)?.rate ?? null);
  useEffect(() => {
    let live = true;
    const get = () => void load(currency).then((r) => live && setRate(r));
    get();
    const id = setInterval(get, 5 * 60_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [currency]);
  // A rate for another currency (just switched) is not this one's.
  return rate?.currency === currency ? rate : null;
}

export const rateSource = (r: { source: RateSource }, t: (en: string, id: string) => string) =>
  r.source === "coingecko"
    ? t("live market rate, CoinGecko", "kurs pasar live, CoinGecko")
    : r.source === "er-api"
      ? t("live USD rate, open.er-api", "kurs USD live, open.er-api")
      : t("indicative rate (live rate unavailable)", "kurs indikatif (kurs live tidak tersedia)");
