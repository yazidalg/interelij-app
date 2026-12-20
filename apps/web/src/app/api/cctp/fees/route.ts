import type { NextRequest } from "next/server";
import { chainByDomain } from "@/lib/cctp";
import { fetchFastFeeBps } from "@/lib/server/cctp";

/**
 * Circle's minimum fee for a fast burn into Stellar, in basis points (Iris, read on the server: some networks cannot
 * reach *.circle.com from the browser). `fastFeeBps: null` means use a standard burn (no fee, slower).
 */
export async function GET(request: NextRequest) {
  const domain = Number(request.nextUrl.searchParams.get("source"));
  if (!chainByDomain(domain)) return Response.json({ error: "source must be 0, 3 or 6" }, { status: 400 });
  const fastFeeBps = await fetchFastFeeBps(domain).catch((e) => {
    console.error("cctp fee read failed", e);
    return null;
  });
  return Response.json({ fastFeeBps });
}
