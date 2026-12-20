import { addApprovalSignature } from "@/lib/server/approvals";
import { requireSession } from "@/lib/server/auth";
import { releaseStage } from "@/lib/server/release";
import { StageError } from "@/lib/server/stages";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

/**
 * Adds a steward's Freighter signature: the signed approval XDR (version 1 programs) or the base64 signature of the
 * steward account's auth entry (version 2). Submits the approval once enough stewards have signed.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/approval/sign">) {
  const { id, stage } = await ctx.params;
  const body = await request.json().catch(() => null);
  const signedXdr = String(body?.signedXdr ?? body?.signature ?? "");
  if (!signedXdr) return Response.json({ error: "signedXdr or signature is required" }, { status: 400 });
  try {
    const steward = requireSession(request);
    const result = await addApprovalSignature(id, Number(stage), steward, signedXdr);
    if (!result.submitted) return Response.json(result);
    // Approved on chain: release to the payout account and start the rupiah payout right away.
    try {
      return Response.json({ submitted: true, stage: await releaseStage(id, Number(stage)) });
    } catch (e) {
      console.error("release after approval failed", e);
      const why = e instanceof StageError ? e.message : "Approved, but the release failed. A steward can retry it.";
      return Response.json({ ...result, releaseError: why });
    }
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("approval sign failed", e);
    return Response.json({ error: "Could not submit the approval to Stellar. Try again." }, { status: 502 });
  }
}
