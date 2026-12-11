import { RelayRefused, relay } from "@/lib/server/relay";

// Waits on Stellar simulation and submission.
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 30;
const hits = new Map<string, number[]>();

/** Smart Account Kit relayer protocol: POST { func, auth } -> { success, data: { hash, status } }. */
export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (hits.get(client) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    return Response.json({ success: false, error: "Too many wallet transactions. Wait a few minutes.", code: "RATE_LIMITED" }, { status: 429 });
  }
  hits.set(client, [...recent, now]);

  const body = await request.json().catch(() => null);
  if (typeof body?.func !== "string" || !Array.isArray(body?.auth) || body.auth.some((a: unknown) => typeof a !== "string")) {
    return Response.json({ success: false, error: "Expected { func, auth }", code: "INVALID_PARAMS" }, { status: 400 });
  }
  try {
    return Response.json({ success: true, data: await relay({ func: body.func, auth: body.auth }) });
  } catch (e) {
    if (e instanceof RelayRefused) return Response.json({ success: false, error: e.message, code: "UNAUTHORIZED" }, { status: 403 });
    console.error("relay failed", e);
    const message = e instanceof Error ? e.message : "Relay failed";
    return Response.json({ success: false, error: message, code: "SIMULATION_FAILED" }, { status: 502 });
  }
}
