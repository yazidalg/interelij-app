import { z } from "zod";
import { linkDonation, CctpRejectedError } from "@/lib/server/cctp";

const bodySchema = z.object({
  burnTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "burnTxHash must be a 0x-prefixed 32-byte hash"),
  donationTxHash: z.string().regex(/^[0-9a-f]{64}$/i, "donationTxHash must be a 64-char hex hash"),
});

/**
 * After a cross-chain gift's USDC was given through the normal donate step: puts the EVM burn and the Stellar mint
 * on that donation's receipt. Checked on chain: the donation tx must move USDC out of the wallet the burn minted to.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  try {
    const t = await linkDonation(parsed.data.burnTxHash.toLowerCase(), parsed.data.donationTxHash.toLowerCase());
    return Response.json({ ok: true, burnTxHash: t.burnTxHash, mintTxHash: t.mintTxHash });
  } catch (e) {
    if (e instanceof CctpRejectedError) return Response.json({ error: e.message }, { status: 422 });
    console.error("cctp link failed", e);
    return Response.json({ error: "Could not read the donation from Stellar" }, { status: 502 });
  }
}
