import "server-only";
import type { Donation, Program } from "@/lib/program";
import { getStore } from "./store";
import { getEscrow } from "./trustless-work";

export type StageStatus = "funding" | "approved" | "released" | "disputed";

export type ProgramView = {
  program: Program;
  /** Live from Trustless Work (validated on chain). Null when TW is unreachable; the page still renders. */
  escrow: { balanceUsdc: number; stages: { status: StageStatus }[] } | null;
  donations: Pick<Donation, "txHash" | "amountUsdc" | "createdAt">[];
};

export async function getProgramView(id: string): Promise<ProgramView | null> {
  const store = getStore();
  const program = await store.getProgram(id);
  if (!program) return null;
  const [escrow, donations] = await Promise.all([
    getEscrow(program.escrowContractId).catch((e) => {
      console.error("escrow read failed", e);
      return null;
    }),
    store.listDonations(id),
  ]);
  return {
    program,
    escrow: escrow && {
      balanceUsdc: escrow.balance,
      stages: program.stages.map((_, i) => {
        const f = escrow.milestones[i]?.flags ?? {};
        return { status: f.disputed ? "disputed" : f.released ? "released" : f.approved ? "approved" : "funding" };
      }),
    },
    // Receipt codes stay out of public views: they are for the donor's own lookup.
    donations: donations.map(({ txHash, amountUsdc, createdAt }) => ({ txHash, amountUsdc, createdAt })),
  };
}
