import "server-only";
import type { Donation, Program, StageReport, StageState } from "@/lib/program";
import { getStageObjections, type StageObjections } from "./registry";
import { getStore } from "./store";
import { getEscrow } from "./trustless-work";

export type StageStatus = "funding" | "approved" | "released" | "disputed";

export type StageView = {
  /** Milestone flags read from the escrow contract (on chain). */
  status: StageStatus;
  /** Our lifecycle record: request, invoice, approval signatures, release, payout. */
  state: StageState | null;
  /** From the registry contract. Null when the read failed. */
  objections: StageObjections | null;
  /** The steward's report after release (paid receipt, work photos), once posted. */
  report: StageReport | null;
};

export type ProgramView = {
  program: Program;
  /** USDC balance of the escrow contract, read on chain. Null when the read failed; the page still renders. */
  escrow: { balanceUsdc: number } | null;
  stages: StageView[];
  donations: Pick<Donation, "txHash" | "amountUsdc" | "createdAt">[];
};

const logNull = (what: string) => (e: unknown) => {
  console.error(`${what} read failed`, e);
  return null;
};

export async function getProgramView(id: string): Promise<ProgramView | null> {
  const store = getStore();
  const program = await store.getProgram(id);
  if (!program) return null;
  const [escrow, donations, states, objections, reports] = await Promise.all([
    getEscrow(program.escrowContractId).catch(logNull("escrow")),
    store.listDonations(id),
    store.listStages(id),
    Promise.all(program.stages.map((_, i) => getStageObjections(program, i).catch(logNull("objections")))),
    store.listReports(id),
  ]);
  return {
    program,
    escrow: escrow && { balanceUsdc: escrow.balance },
    stages: program.stages.map((_, i) => {
      const f = escrow?.milestones[i]?.flags ?? {};
      const state = states.find((s) => s.stage === i) ?? null;
      const status: StageStatus = f.disputed ? "disputed" : f.released ? "released" : f.approved ? "approved" : "funding";
      return { status, state, objections: objections[i], report: reports.find((r) => r.stage === i) ?? null };
    }),
    // Receipt codes stay out of public views: they are for the donor's own lookup.
    donations: donations.map(({ txHash, amountUsdc, createdAt }) => ({ txHash, amountUsdc, createdAt })),
  };
}
