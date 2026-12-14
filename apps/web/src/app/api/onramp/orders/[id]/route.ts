import { getOrder, onRampErrorResponse } from "@/lib/server/onramp";

/** Status of a local-currency top-up order: pending, completed (with the USDC tx hash) or failed. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^onr_[0-9a-f]{16}$/.test(id)) return Response.json({ error: "Order not found" }, { status: 404 });
  try {
    const order = await getOrder(id);
    if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
    return Response.json({ order });
  } catch (e) {
    return onRampErrorResponse(e);
  }
}
