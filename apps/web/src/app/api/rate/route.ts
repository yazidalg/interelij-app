import { getIdrRate } from "@/lib/server/fx";

/** Live rupiah per USDC (market price, not an oracle). See src/lib/server/fx.ts. */
export async function GET() {
  return Response.json(await getIdrRate(), { headers: { "cache-control": "public, max-age=60" } });
}
