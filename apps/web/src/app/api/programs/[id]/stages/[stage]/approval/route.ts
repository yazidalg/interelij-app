import { StrKey } from "@stellar/stellar-sdk";
import { getOrStartApproval } from "@/lib/server/approvals";
import { StageError } from "@/lib/server/stages";

// TODO(auth): `steward` is the connected Freighter address; the signature on the XDR is what counts on chain.
/** Returns the pending approve XDR for stewards to sign (creates or rebuilds it as needed). */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/approval">) {
  const { id, stage } = await ctx.params;
  const body = await request.json().catch(() => null);
  const steward = String(body?.steward ?? "");
  if (!StrKey.isValidEd25519PublicKey(steward)) return Response.json({ error: "steward must be a G-address" }, { status: 400 });
  try {
    const state = await getOrStartApproval(id, Number(stage), steward, { rebuild: body?.rebuild === true });
    return Response.json({ approval: state.approval });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("approval start failed", e);
    return Response.json({ error: "Could not build the approval transaction. Try again." }, { status: 502 });
  }
}
