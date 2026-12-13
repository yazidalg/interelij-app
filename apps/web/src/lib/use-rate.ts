"use client";

import { useEffect, useState } from "react";

// The live rupiah rate (GET /api/rate), shared by every component on the page and refreshed every 5 minutes.

export type IdrRate = { idrPerUsdc: number; source: "coingecko" | "er-api" | "indicative"; at: string };

let current: IdrRate | null = null;
let inflight: Promise<IdrRate | null> | null = null;
let fetchedAt = 0;

function load(): Promise<IdrRate | null> {
  if (current && Date.now() - fetchedAt < 5 * 60_000) return Promise.resolve(current);
  return (inflight ??= fetch("/api/rate")
    .then((r) => (r.ok ? (r.json() as Promise<IdrRate>) : null))
    .then((r) => {
      if (r) {
        current = r;
        fetchedAt = Date.now();
      }
      return current;
    })
    .catch(() => current)
    .finally(() => {
      inflight = null;
    }));
}

export function useIdrRate(): IdrRate | null {
  const [rate, setRate] = useState<IdrRate | null>(current);
  useEffect(() => {
    let live = true;
    const get = () => void load().then((r) => live && setRate(r));
    get();
    const id = setInterval(get, 5 * 60_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);
  return rate;
}

export const rateSource = (r: IdrRate, t: (en: string, id: string) => string) =>
  r.source === "coingecko"
    ? t("live market rate, CoinGecko", "kurs pasar live, CoinGecko")
    : r.source === "er-api"
      ? t("live USD rate, open.er-api", "kurs USD live, open.er-api")
      : t("indicative rate (live rate unavailable)", "kurs indikatif (kurs live tidak tersedia)");
