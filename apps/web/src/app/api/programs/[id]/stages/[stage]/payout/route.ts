import { refreshPayout } from "@/lib/server/release";
import { StageError } from "@/lib/server/stages";

/** Polls the Gaian order (there are no webhooks) and returns the stage with its updated payout. */
export async function POST(_req: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/payout">) {
  const { id, stage } = await ctx.params;
  try {
    return Response.json({ stage: await refreshPayout(id, Number(stage)) });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("payout poll failed", e);
    return Response.json({ error: "Could not reach the payout provider" }, { status: 502 });
  }
}
