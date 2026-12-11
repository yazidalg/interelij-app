import { z } from "zod";
import type { Donation } from "@/lib/program";
import { newReceiptCode } from "@/lib/receipt";
import { DonationVerifyError, verifyUsdcDeposit } from "@/lib/server/stellar";
import { getStore } from "@/lib/server/store";

const bodySchema = z.object({ txHash: z.string().regex(/^[0-9a-f]{64}$/i, "txHash must be a 64-char hex hash") });

export async function GET(_req: Request, ctx: RouteContext<"/api/programs/[id]/donations">) {
  const { id } = await ctx.params;
  return Response.json({ donations: await getStore().listDonations(id) });
}

/** Records a donation after checking on chain that the tx moved USDC into this program's escrow. */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/donations">) {
  const { id } = await ctx.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const txHash = parsed.data.txHash.toLowerCase();

  const store = getStore();
  const program = await store.getProgram(id);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });

  let amountUsdc: number;
  try {
    ({ amountUsdc } = await verifyUsdcDeposit(txHash, program.escrowContractId));
  } catch (e) {
    if (e instanceof DonationVerifyError) return Response.json({ error: e.message }, { status: 422 });
    console.error("donation verify failed", e);
    return Response.json({ error: "Could not read the transaction from Stellar" }, { status: 502 });
  }

  // TODO(zk, next prompt): accept the Poseidon commitment from the browser here, check it is a canonical
  // field element, and register it in the registry contract (or confirm the browser did) before saving.
  const candidate: Donation = {
    receiptCode: newReceiptCode(),
    programId: program.id,
    txHash,
    amountUsdc,
    createdAt: new Date().toISOString(),
    commitment: null,
  };
  const donation = await store.insertDonation(candidate);
  if (donation.programId !== program.id) {
    return Response.json({ error: "This transaction is already recorded for another program" }, { status: 409 });
  }
  return Response.json({ donation }, { status: donation === candidate ? 201 : 200 });
}
