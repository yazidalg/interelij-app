import { StrKey } from "@stellar/stellar-sdk";
import { releaseStage } from "@/lib/server/release";
import { StageError, assertSteward, loadProgramStage } from "@/lib/server/stages";

/** Retries the release and payout for an approved stage (normally they run right after the approval lands). */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/release">) {
  const { id, stage } = await ctx.params;
  const body = await request.json().catch(() => null);
  const steward = String(body?.steward ?? "");
  if (!StrKey.isValidEd25519PublicKey(steward)) return Response.json({ error: "steward must be a G-address" }, { status: 400 });
  try {
    const { program } = await loadProgramStage(id, Number(stage));
    assertSteward(program, steward);
    return Response.json({ stage: await releaseStage(id, Number(stage)) });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("release failed", e);
    return Response.json({ error: "Release or payout failed. You can retry." }, { status: 502 });
  }
}
