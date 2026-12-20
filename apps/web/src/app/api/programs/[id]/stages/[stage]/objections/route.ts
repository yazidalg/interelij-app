import { z } from "zod";
import type { Program } from "@/lib/program";
import { ContractError, RegistryErrorCode, submitObjection } from "@/lib/server/registry";
import { StageError, loadProgramStage } from "@/lib/server/stages";
import { getStore } from "@/lib/server/store";
import { FIELD_P } from "@/lib/zk";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

const field = z.string().regex(/^\d{1,78}$/).refine((v) => BigInt(v) < FIELD_P, "not a field element");
const bodySchema = z.object({
  proof: z.object({ a: z.string().regex(/^[0-9a-f]{128}$/), b: z.string().regex(/^[0-9a-f]{256}$/), c: z.string().regex(/^[0-9a-f]{128}$/) }),
  root: field,
  nullifierHash: field,
});

const CONTRACT_ERRORS: Record<number, [number, string]> = {
  [RegistryErrorCode.NullifierUsed]: [409, "You already objected to this stage. Each donation can object once per stage."],
  [RegistryErrorCode.WindowClosed]: [409, "Objections for this stage are closed."],
  [RegistryErrorCode.UnknownRoot]: [409, "The donor list changed while you were proving. Please try again."],
  [RegistryErrorCode.InvalidProof]: [422, "The proof did not verify."],
  [RegistryErrorCode.NotInField]: [422, "The proof inputs are not valid field elements."],
};

/**
 * Relays an anonymous objection to the registry. The backend pays the fee, so the donor's wallet never
 * appears on the objection transaction; the proof alone authorizes it. The request carries no identity.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/objections">) {
  const { id, stage: stageParam } = await ctx.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Malformed objection proof" }, { status: 400 });

  const stage = Number(stageParam);
  let program: Program;
  try {
    const loaded = await loadProgramStage(id, stage);
    if (loaded.state?.status !== "requested") throw new StageError("This stage is not open for objections");
    program = loaded.program;
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }

  try {
    const { proof, root, nullifierHash } = parsed.data;
    const { txHash, count } = await submitObjection(program, stage, proof, BigInt(root), BigInt(nullifierHash));
    // Mirror of the on-chain record, for the dashboard. The chain stays authoritative if this write fails.
    await getStore()
      .insertObjection({ programId: id, stage, nullifierHash, txHash, countAfter: count, createdAt: new Date().toISOString() })
      .catch((e) => console.error("objection mirror write failed", e));
    return Response.json({ txHash, count }, { status: 201 });
  } catch (e) {
    if (e instanceof ContractError && CONTRACT_ERRORS[e.code]) {
      const [status, error] = CONTRACT_ERRORS[e.code];
      return Response.json({ error, code: e.code }, { status });
    }
    console.error("objection submit failed", e);
    return Response.json({ error: "Could not submit the objection to Stellar. Try again." }, { status: 502 });
  }
}
