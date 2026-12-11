import { createProgramSchema } from "@/lib/program";
import { requireSession } from "@/lib/server/auth";
import { createProgram } from "@/lib/server/programs";
import { StageError } from "@/lib/server/stages";
import { getStore } from "@/lib/server/store";
import { TrustlessWorkError } from "@/lib/server/trustless-work";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

export async function GET() {
  return Response.json({ programs: await getStore().listPrograms() });
}

/** Signed-in stewards create programs; the creator is the session address and must be one of the 3 stewards. */
export async function POST(request: Request) {
  let creator: string;
  try {
    creator = requireSession(request);
  } catch (e) {
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
  const body = await request.json().catch(() => null);
  const parsed = createProgramSchema.safeParse(body && { ...body, creator });
  if (!parsed.success) {
    return Response.json({ error: "Invalid program", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const program = await createProgram(parsed.data);
    return Response.json({ program }, { status: 201 });
  } catch (e) {
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof TrustlessWorkError) return Response.json({ error: e.message }, { status: 502 });
    console.error("create program failed", e);
    return Response.json({ error: "Could not create the program on Stellar" }, { status: 500 });
  }
}
