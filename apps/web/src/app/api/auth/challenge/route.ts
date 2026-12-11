import { buildChallenge } from "@/lib/server/auth";
import { StageError } from "@/lib/server/stages";

/** Step 1 of steward sign-in: a SEP-10 style challenge transaction for the steward to sign in Freighter. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  try {
    return Response.json({ transaction: buildChallenge(String(body?.address ?? "")) });
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
