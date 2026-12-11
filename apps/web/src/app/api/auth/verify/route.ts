import { createSessionCookie, verifyChallenge } from "@/lib/server/auth";
import { StageError } from "@/lib/server/stages";

/** Step 2: checks the signed challenge and sets the steward session cookie. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const transaction = String(body?.transaction ?? "");
  if (!transaction) return Response.json({ error: "transaction is required" }, { status: 400 });
  try {
    const address = verifyChallenge(transaction);
    return Response.json({ address }, { headers: { "set-cookie": createSessionCookie(address) } });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
