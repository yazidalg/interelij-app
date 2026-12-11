import { getProgramView } from "@/lib/server/program-view";

export async function GET(_req: Request, ctx: RouteContext<"/api/programs/[id]">) {
  const { id } = await ctx.params;
  const view = await getProgramView(id);
  if (!view) return Response.json({ error: "Program not found" }, { status: 404 });
  return Response.json(view);
}
