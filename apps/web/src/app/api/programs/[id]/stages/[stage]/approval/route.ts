import { getOrStartApproval } from "@/lib/server/approvals";
import { requireSession } from "@/lib/server/auth";
import { StageError } from "@/lib/server/stages";

/** Returns the pending approve XDR for stewards to sign (creates or rebuilds it as needed). */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/approval">) {
  const { id, stage } = await ctx.params;
  const body = await request.json().catch(() => null);
  try {
    const steward = requireSession(request);
    const state = await getOrStartApproval(id, Number(stage), steward, { rebuild: body?.rebuild === true });
    return Response.json({ approval: state.approval });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("approval start failed", e);
    return Response.json({ error: "Could not build the approval transaction. Try again." }, { status: 502 });
  }
}
