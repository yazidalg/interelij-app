import { z } from "zod";
import { getStore } from "@/lib/server/store";
import { TxRejectedError, submitSignedXdr } from "@/lib/server/stellar";
import { NotADonationError, parseDonationTx } from "../donation-tx";

// Waits on Stellar transactions (submit + poll).
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

const bodySchema = z.object({
  programId: z.string().min(1, "programId is required"),
  signedXdr: z.string().min(1, "signedXdr is required").max(20_000, "signedXdr is too large"),
});

// Stellar result codes the donor can act on. Anything else falls back to the generic message.
const REJECTED: Record<string, string> = {
  txBadSeq: "Your wallet sent another transaction meanwhile. Try the donation again.",
  txTooLate: "The signature expired before it reached Stellar. Try the donation again.",
  txInsufficientBalance: "Not enough XLM in your account for the network fee. Add a little test XLM and try again.",
  txInsufficientFee: "Stellar is busy and the fee was too low. Try again in a moment.",
  txBadAuth: "The signature does not match this account. Sign with the same wallet you connected.",
  txNoAccount: "This Stellar account does not exist on testnet yet. Fund it with test XLM first.",
};

/**
 * Donating from a Stellar wallet, step 2: submits the wallet-signed transfer and waits until it succeeds, so the
 * donations route can verify it right away. Accepts only a single USDC transfer into this program's escrow.
 */
export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (hits.get(client) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    return Response.json({ error: "Too many donations from this device. Wait a few minutes." }, { status: 429 });
  }
  hits.set(client, [...recent, now]);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const program = await getStore().getProgram(parsed.data.programId);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });

  try {
    parseDonationTx(parsed.data.signedXdr, program.escrowContractId);
  } catch (e) {
    if (e instanceof NotADonationError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }

  try {
    return Response.json({ txHash: await submitSignedXdr(parsed.data.signedXdr) });
  } catch (e) {
    if (e instanceof TxRejectedError) {
      const known = Object.entries(REJECTED).find(([code]) => e.code === code)?.[1];
      if (known) return Response.json({ error: known }, { status: 422 });
      console.error("donation rejected", e.code);
      return Response.json(
        { error: "Stellar rejected the transfer. Check your USDC and XLM balances, then try again." },
        { status: 422 },
      );
    }
    console.error("donation submit failed", e);
    return Response.json({ error: "Could not reach Stellar to submit the transfer. Try again." }, { status: 502 });
  }
}
