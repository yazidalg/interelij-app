import { StrKey } from "@stellar/stellar-sdk";
import { addApprovalSignature } from "@/lib/server/approvals";
import { StageError } from "@/lib/server/stages";

/** Adds a steward's Freighter signature; submits the approval once enough stewards have signed. */
export async function POST(request: Request, ctx: RouteContext<"/api/programs/[id]/stages/[stage]/approval/sign">) {
  const { id, stage } = await ctx.params;
  const body = await request.json().catch(() => null);
  const steward = String(body?.steward ?? "");
  const signedXdr = String(body?.signedXdr ?? "");
  if (!StrKey.isValidEd25519PublicKey(steward) || !signedXdr) {
    return Response.json({ error: "steward and signedXdr are required" }, { status: 400 });
  }
  try {
    const result = await addApprovalSignature(id, Number(stage), steward, signedXdr);
    return Response.json(result);
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("approval sign failed", e);
    return Response.json({ error: "Could not submit the approval to Stellar. Try again." }, { status: 502 });
  }
}
