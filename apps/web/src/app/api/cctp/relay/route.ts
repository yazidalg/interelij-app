import { z } from "zod";
import { chainByDomain, isStellarRecipient } from "@/lib/cctp";
import { CctpRejectedError, IrisError, publicTransfer, relayBurn } from "@/lib/server/cctp";

// Waits on Iris and, once attested, on the Stellar mint (submit + poll).
export const maxDuration = 60;

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;
const hits = new Map<string, number[]>();

const bodySchema = z.object({
  sourceDomain: z.number().int().refine((d) => !!chainByDomain(d), "sourceDomain must be Ethereum (0), Arbitrum (3) or Base Sepolia (6)"),
  burnTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "burnTxHash must be a 0x-prefixed 32-byte hash"),
  recipient: z.string().refine(isStellarRecipient, "recipient must be a Stellar G or C address"),
});

/**
 * Give from another chain, server step: the browser polls this with its burn tx until the status is "minted".
 * Records the burn, reads Circle's attestation (Iris) and, once it is ready and the message is a burn into the
 * forwarder for this recipient, submits mint_and_forward paid by the release signer. Idempotent per burn tx.
 */
export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (hits.get(client) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return Response.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  hits.set(client, [...recent, now]);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  try {
    return Response.json({ transfer: publicTransfer(await relayBurn(parsed.data)) });
  } catch (e) {
    if (e instanceof CctpRejectedError) return Response.json({ error: e.message }, { status: 422 });
    if (e instanceof IrisError) return Response.json({ error: "Circle's attestation service is not answering. Trying again shortly." }, { status: 502 });
    console.error("cctp relay failed", e);
    return Response.json({ error: "Could not mint on Stellar yet. Trying again shortly." }, { status: 502 });
  }
}
