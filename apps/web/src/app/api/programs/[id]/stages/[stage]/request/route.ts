import { requireSession } from "@/lib/server/auth";
import { StageError, requestStage } from "@/lib/server/stages";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/request">) {
  const { id, stage } = await ctx.params;
  const form = await request.formData().catch(() => null);
  const note = String(form?.get("note") ?? "").trim().slice(0, 1000);
  const invoice = form?.get("invoice");
  if (!(invoice instanceof File) || invoice.size === 0) return Response.json({ error: "Attach the invoice" }, { status: 400 });

  try {
    const steward = requireSession(request);
    const state = await requestStage({ programId: id, stage: Number(stage), steward, note, invoice });
    return Response.json({ stage: state }, { status: 201 });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    console.error("stage request failed", e);
    return Response.json({ error: "Could not open the stage on Stellar. Try again." }, { status: 502 });
  }
}
