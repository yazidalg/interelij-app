import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionAddress } from "./auth";
import { getProgramView, type ProgramView } from "./program-view";
import { getStore } from "./store";

// Data for the steward board and the donor app: every program's view (escrow, stages, objections, donations),
// read at request time. Pages call this only inside a Suspense boundary after `await connection()`.

export async function loadViews(): Promise<ProgramView[]> {
  const programs = await getStore().listPrograms();
  const views = await Promise.all(programs.map((p) => getProgramView(p.id)));
  return views.filter((v): v is ProgramView => v !== null);
}

/** Verified anonymous objections (time and registry tx only; the nullifier stays on the server). */
export type ObjectionEvent = { programId: string; stage: number; at: string; txHash: string; countAfter: number };

export async function loadObjections(programIds: string[]): Promise<ObjectionEvent[]> {
  const store = getStore();
  const lists = await Promise.all(programIds.map((id) => store.listObjections(id)));
  return lists
    .flat()
    .map((o) => ({ programId: o.programId, stage: o.stage, at: o.createdAt, txHash: o.txHash, countAfter: o.countAfter }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** The signed-in steward (session cookie), or null. */
export async function currentSteward(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  if (!value) return null;
  return sessionAddress(new Request("http://local/", { headers: { cookie: `${SESSION_COOKIE}=${value}` } }));
}
