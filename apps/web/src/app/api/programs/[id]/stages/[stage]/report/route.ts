import { requireSession } from "@/lib/server/auth";
import { StageError, postReport } from "@/lib/server/stages";

/** A steward posts a released stage's report: paid receipt(s) and photos of the work (multipart form). */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/report">) {
  const { id, stage } = await ctx.params;
  const form = await request.formData().catch(() => null);
  const files = (name: string) => (form?.getAll(name) ?? []).filter((f): f is File => f instanceof File && f.size > 0);
  try {
    const steward = requireSession(request);
    const report = await postReport({
      programId: id,
      stage: Number(stage),
      steward,
      note: String(form?.get("note") ?? "").trim().slice(0, 1000),
      receipts: files("receipt"),
      photos: files("photo"),
    });
    return Response.json({ report }, { status: 201 });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    console.error("stage report failed", e);
    return Response.json({ error: "Could not save the report. Try again." }, { status: 500 });
  }
}
