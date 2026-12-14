import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { getStore } from "@/lib/server/store";
import { DonorAccountError, buildDonationTx } from "../donation-tx";

// Reads the donor's account and simulates the transfer on Stellar RPC.
export const maxDuration = 30;

const bodySchema = z.object({
  from: z
    .string()
    .trim()
    .refine((a) => StrKey.isValidEd25519PublicKey(a), "from must be a Stellar G-address"),
  programId: z.string().min(1, "programId is required"),
  amountUsdc: z
    .number()
    .finite()
    .min(0.01, "The amount must be at least 0.01 USDC")
    .max(1_000_000, "The amount is too large"),
});

/** Donating from a Stellar wallet, step 1: the unsigned USDC transfer from the donor into the program's escrow. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { from, programId, amountUsdc } = parsed.data;

  const program = await getStore().getProgram(programId);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });

  try {
    return Response.json({ xdr: await buildDonationTx(from, program.escrowContractId, amountUsdc) });
  } catch (e) {
    if (e instanceof DonorAccountError) return Response.json({ error: e.message }, { status: 422 });
    console.error("donation build failed", e);
    return Response.json({ error: "Could not prepare the transfer on Stellar. Try again." }, { status: 502 });
  }
}
