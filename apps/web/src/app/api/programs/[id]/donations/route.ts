import { z } from "zod";
import type { Donation } from "@/lib/program";
import { newReceiptCode } from "@/lib/receipt";
import { ContractError, RegistryErrorCode, registerCommitment, verifyAtomicDonation } from "@/lib/server/registry";
import { DonationVerifyError, verifyUsdcDeposit } from "@/lib/server/stellar";
import { getStore } from "@/lib/server/store";
import { FIELD_P } from "@/lib/zk";
import { isDonorCountry } from "@/lib/places";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

const bodySchema = z.object({
  txHash: z.string().regex(/^[0-9a-f]{64}$/i, "txHash must be a 64-char hex hash"),
  commitment: z
    .string()
    .regex(/^\d{1,78}$/, "commitment must be a decimal field element")
    .refine((c) => BigInt(c) < FIELD_P, "commitment must be below the BN254 field modulus"),
  /** Optional, from the donor's profile: where they live, for the per-country totals on house pages. */
  country: z.string().refine(isDonorCountry, "country must be one of the listed donor countries").optional(),
});

export async function GET(_req: Request, ctx: RouteContext<"/api/programs/[id]/donations">) {
  const { id } = await ctx.params;
  // The donor's country is never listed per donation, only summed per country on house pages.
  const donations = (await getStore().listDonations(id)).map((d) => ({ ...d, donorCountry: undefined }));
  return Response.json({ donations });
}

/**
 * Records a donation.
 *   Version 2 programs: the tx is the donor's registry donate(), which already moved the USDC and appended the
 *   commitment; this checks its event matches the posted commitment and stores the leaf index.
 *   Version 1 programs: checks on chain that the tx moved USDC into the escrow, then the backend registers the
 *   donor's Poseidon commitment (the transfer and the registry call are separate transactions there).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/donations">) {
  const { id } = await ctx.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const txHash = parsed.data.txHash.toLowerCase();
  const commitment = BigInt(parsed.data.commitment);

  const store = getStore();
  const program = await store.getProgram(id);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });

  const existing = await store.getDonationByTx(txHash);
  if (existing) {
    if (existing.programId !== program.id) {
      return Response.json({ error: "This transaction is already recorded for another program" }, { status: 409 });
    }
    return Response.json({ donation: existing }, { status: 200 });
  }

  let amountUsdc: number;
  let registered: { txHash: string; leafIndex: number } | null = null;
  try {
    if (program.version === 2) {
      // The donor's own donate() call moved the USDC and appended this commitment in one transaction: read the
      // leaf from its event. Nothing is registered by the backend, and no one else can attach a commitment.
      const atomic = await verifyAtomicDonation(txHash, program, commitment);
      amountUsdc = atomic.amountUsdc;
      registered = { txHash, leafIndex: atomic.leafIndex };
    } else {
      ({ amountUsdc } = await verifyUsdcDeposit(txHash, program.escrowContractId));
    }
  } catch (e) {
    if (e instanceof DonationVerifyError) return Response.json({ error: e.message }, { status: 422 });
    console.error("donation verify failed", e);
    return Response.json({ error: "Could not read the transaction from Stellar" }, { status: 502 });
  }

  // Version 1 programs, known gap: whoever first posts a verified tx hash attaches the commitment. Version 2
  // programs close it with the registry's atomic donate().
  try {
    registered ??= await registerCommitment(program, commitment);
  } catch (e) {
    if (e instanceof ContractError && e.code === RegistryErrorCode.DuplicateCommitment) {
      return Response.json({ error: "This commitment is already registered. Generate a new secret." }, { status: 409 });
    }
    console.error("register commitment failed", e);
    return Response.json({ error: "Could not register the commitment on Stellar. Try again." }, { status: 502 });
  }

  const candidate: Donation = {
    receiptCode: newReceiptCode(),
    programId: program.id,
    txHash,
    amountUsdc,
    createdAt: new Date().toISOString(),
    commitment: commitment.toString(),
    leafIndex: registered.leafIndex,
    commitmentTxHash: registered.txHash,
    donorCountry: parsed.data.country ?? null,
  };
  const donation = await store.insertDonation(candidate);
  return Response.json({ donation }, { status: donation === candidate ? 201 : 200 });
}
