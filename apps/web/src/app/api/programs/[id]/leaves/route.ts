import { getRegistryRoot } from "@/lib/server/registry";
import { getStore } from "@/lib/server/store";

/**
 * The program's registered commitments in leaf order, plus the registry's current root, so the browser can
 * build a Merkle path and check it is in sync with the chain before proving. Commitments are public anyway:
 * the registry emits each one in an event.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/programs/[id]/leaves">) {
  const { id } = await ctx.params;
  const store = getStore();
  const program = await store.getProgram(id);
  if (!program) return Response.json({ error: "Program not found" }, { status: 404 });
  const registered = (await store.listDonations(id))
    .filter((d) => d.commitment !== null && d.leafIndex !== null)
    .toSorted((a, b) => a.leafIndex! - b.leafIndex!);
  if (registered.some((d, i) => d.leafIndex !== i)) {
    console.error(`leaf gap in program ${id}`);
    return Response.json({ error: "Donation records are out of sync with the registry" }, { status: 500 });
  }
  return Response.json({ leaves: registered.map((d) => d.commitment), root: (await getRegistryRoot(program)).toString() });
}
