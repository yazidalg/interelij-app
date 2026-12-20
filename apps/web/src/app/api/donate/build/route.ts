import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { getStore } from "@/lib/server/store";
import { FIELD_P } from "@/lib/zk";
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
  /** Version 2 programs: the donor's Poseidon commitment, made in the browser; donate() registers it on chain. */
  commitment: z
    .string()
    .regex(/^\d{1,78}$/, "commitment must be a decimal field element")
    .refine((c) => BigInt(c) < FIELD_P, "commitment must be below the BN254 field modulus")
    .optional(),
});

/**
 * Donating from a Stellar wallet, step 1: the unsigned donation. Version 1 programs: a USDC transfer into the
 * escrow. Version 2 programs: the registry's donate(), which also registers the commitment in the same transaction.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { from, programId, amountUsdc, commitment } = parsed.data;

  const program = await getStore().getProgram(programId);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });
  if (program.version === 2 && commitment === undefined) {
    return Response.json({ error: "commitment is required for this program" }, { status: 400 });
  }

  try {
    const c = commitment === undefined ? undefined : BigInt(commitment);
    return Response.json({ xdr: await buildDonationTx(from, program, amountUsdc, c) });
  } catch (e) {
    if (e instanceof DonorAccountError) return Response.json({ error: e.message }, { status: 422 });
    console.error("donation build failed", e);
    return Response.json({ error: "Could not prepare the transfer on Stellar. Try again." }, { status: 502 });
  }
}
