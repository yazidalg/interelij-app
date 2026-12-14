import type { NextRequest } from "next/server";
import { countryForCurrency } from "@/lib/asean";
import { getFiatRate } from "@/lib/server/fx";

/** Live local currency per USDC (market price, not an oracle), `?currency=MYR`; rupiah by default. See src/lib/server/fx.ts. */
export async function GET(request: NextRequest) {
  const currency = (request.nextUrl.searchParams.get("currency") ?? "IDR").toUpperCase();
  const country = countryForCurrency(currency);
  if (!country) return Response.json({ error: "Send an ASEAN currency code, e.g. IDR or MYR" }, { status: 400 });
  return Response.json(await getFiatRate(country.currency), { headers: { "cache-control": "public, max-age=60" } });
}
