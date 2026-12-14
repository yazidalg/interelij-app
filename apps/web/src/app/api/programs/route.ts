import { createProgramSchema } from "@/lib/program";
import { requireSession } from "@/lib/server/auth";
import { HouseConflictError, MigrationPendingError, ProgramSaveError, createProgram } from "@/lib/server/programs";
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
    const first = parsed.error.issues[0];
    const where = first?.path.length ? `${first.path.join(".")}: ` : "";
    return Response.json({ error: `Invalid program: ${where}${first?.message ?? "check the form"}`, issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const program = await createProgram(parsed.data);
    return Response.json({ program }, { status: 201 });
  } catch (e) {
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof HouseConflictError) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof MigrationPendingError) return Response.json({ error: e.message }, { status: 503 });
    if (e instanceof TrustlessWorkError) return Response.json({ error: e.message }, { status: 502 });
    if (e instanceof ProgramSaveError) return Response.json({ error: e.message }, { status: 500 });
    console.error("create program failed", e);
    return Response.json({ error: "Could not create the program on Stellar" }, { status: 500 });
  }
}
