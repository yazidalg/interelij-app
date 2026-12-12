// Public dashboard data, computed from program views (see src/app/dashboard/README.md for each total).
// Pure and serializable, so it is unit-tested and can be handed to the client component as props.
import type { ProgramView } from "@/lib/server/program-view";

export type DashStageStatus = "released" | "approved" | "objections" | "held" | "locked";

export type DashStage = {
  title: string;
  amountIdr: number;
  amountUsdc: number;
  status: DashStageStatus;
  /** Steward signatures collected on the pending approval. */
  signers: number;
  objections: number;
  donors: number;
  releaseTxHash: string | null;
  invoiceUrl: string | null;
};

export type DashProgram = {
  id: string;
  name: string;
  worshipType: string;
  city: string;
  description: string;
  targetIdr: number;
  /** In escrow now plus everything already released. */
  raisedUsdc: number;
  totalUsdc: number;
  donations: number;
  approvalsTarget: number;
  stewards: string[];
  approverAccount: string;
  escrowContractId: string;
  stages: DashStage[];
};

export type DashPayout = {
  programId: string;
  programName: string;
  stageTitle: string;
  date: string;
  fiatAmount: number;
  settlementUsdc: number;
  status: string;
  mock: boolean;
  usdcUsd: number | null;
  payoutAccount: string;
  releaseTxHash: string | null;
  depositTxHash: string | null;
};

export type DashboardData = {
  totals: {
    programs: number;
    heldUsdc: number;
    releasedUsdc: number;
    rupiahPaid: number;
    deposits: number;
    objections: number;
    stagesOnHold: number;
  };
  programs: DashProgram[];
  payouts: DashPayout[];
};

const PAID = ["completed", "success"];
const round2 = (n: number) => Math.round(n * 100) / 100;

function stageStatus(v: ProgramView["stages"][number]): DashStageStatus {
  if (v.status === "released" || v.state?.status === "released") return "released";
  if (v.status === "approved" || v.state?.status === "approved") return "approved";
  if (v.status === "disputed" || v.objections?.held) return v.state ? "held" : "locked";
  return v.state?.status === "requested" ? "objections" : "locked";
}

export function buildDashboard(views: ProgramView[]): DashboardData {
  const programs: DashProgram[] = views.map(({ program: p, escrow, stages, donations }) => {
    const dashStages = p.stages.map((s, i): DashStage => {
      const v = stages[i];
      return {
        title: s.title,
        amountIdr: s.amountIdr,
        amountUsdc: s.amountUsdc,
        status: stageStatus(v),
        signers: v.state?.approval?.signers.length ?? 0,
        objections: v.objections?.objections ?? 0,
        donors: v.objections?.donors ?? 0,
        releaseTxHash: v.state?.releaseTxHash ?? null,
        invoiceUrl: v.state?.invoice.url ?? null,
      };
    });
    const released = dashStages.reduce((sum, s) => sum + (s.status === "released" ? s.amountUsdc : 0), 0);
    return {
      id: p.id,
      name: p.name,
      worshipType: p.worshipType,
      city: p.city,
      description: p.description,
      targetIdr: p.targetIdr,
      raisedUsdc: round2((escrow?.balanceUsdc ?? 0) + released),
      totalUsdc: round2(p.stages.reduce((sum, s) => sum + s.amountUsdc, 0)),
      donations: donations.length,
      approvalsTarget: p.approvalsTarget,
      stewards: p.stewards,
      approverAccount: p.approverAccount,
      escrowContractId: p.escrowContractId,
      stages: dashStages,
    };
  });

  const payouts: DashPayout[] = views
    .flatMap(({ program: p, stages }) =>
      stages.flatMap((v, i) => {
        const pay = v.state?.payout;
        if (!pay) return [];
        return [
          {
            programId: p.id,
            programName: p.name,
            stageTitle: p.stages[i].title,
            date: v.state?.releasedAt ?? pay.updatedAt,
            fiatAmount: pay.fiatAmount,
            settlementUsdc: pay.settlementUsdc,
            status: pay.status,
            mock: pay.mock,
            usdcUsd: pay.oracle?.usdcUsd ?? null,
            payoutAccount: p.payoutAccount,
            releaseTxHash: v.state?.releaseTxHash ?? null,
            depositTxHash: pay.depositTxHash,
          },
        ];
      }),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const allStages = programs.flatMap((p) => p.stages);
  return {
    totals: {
      programs: programs.length,
      heldUsdc: round2(views.reduce((sum, v) => sum + (v.escrow?.balanceUsdc ?? 0), 0)),
      releasedUsdc: round2(allStages.reduce((sum, s) => sum + (s.status === "released" ? s.amountUsdc : 0), 0)),
      rupiahPaid: payouts.reduce((sum, p) => sum + (PAID.includes(p.status) ? p.fiatAmount : 0), 0),
      // Registered deposits = registry leaf count, the same for every stage of a program.
      deposits: views.reduce((sum, v) => sum + (v.stages[0]?.objections?.donors ?? 0), 0),
      objections: allStages.reduce((sum, s) => sum + s.objections, 0),
      stagesOnHold: allStages.filter((s) => s.status === "held").length,
    },
    programs,
    payouts,
  };
}
