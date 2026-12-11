import { createProgramSchema } from "@/lib/program";
import { createProgram } from "@/lib/server/programs";
import { getStore } from "@/lib/server/store";
import { TrustlessWorkError } from "@/lib/server/trustless-work";

export async function GET() {
  return Response.json({ programs: await getStore().listPrograms() });
}

// TODO(auth): `creator` is taken from the connected Freighter address without a signed challenge.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = createProgramSchema.safeParse(body);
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
