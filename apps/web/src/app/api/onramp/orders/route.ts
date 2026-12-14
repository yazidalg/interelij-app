import { z } from "zod";
import { onRampErrorResponse, placeOrder, readQuote } from "@/lib/server/onramp";

// Local-currency top-up, step 2: pay for a quote. The mock simulates the payment and sends testnet USDC from the
// demo faucet account to the wallet, so it is rate-limited per wallet like POST /api/faucet.

// Waits on a Stellar transaction (submit + poll).
export const maxDuration = 60;

const COOLDOWN_MS = 10 * 60_000;
const lastOrder = new Map<string, number>();

const bodySchema = z.object({ quoteId: z.string().min(1, "quoteId is required").max(4000) });

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  let destination: string;
  try {
    destination = readQuote(parsed.data.quoteId).destination;
  } catch (e) {
    return onRampErrorResponse(e);
  }
  if (Date.now() - (lastOrder.get(destination) ?? 0) < COOLDOWN_MS) {
    return Response.json(
      { error: "This wallet was topped up recently. Try again in a few minutes.", code: "rate_limited" },
      { status: 429 },
    );
  }
  lastOrder.set(destination, Date.now());
  try {
    return Response.json({ order: await placeOrder(parsed.data.quoteId) });
  } catch (e) {
    // Nothing was delivered: let the donor fix it (trustline, new quote) and retry right away.
    lastOrder.delete(destination);
    return onRampErrorResponse(e);
  }
}
