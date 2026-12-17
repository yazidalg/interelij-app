// Public dashboard data, computed from program views (see src/app/dashboard/README.md for each total).
// Pure and serializable, so it is unit-tested and can be handed to the client component as props.
import { COUNTRIES, formatFiat, type CountryCode, type Currency } from "@/lib/asean";
import type { ProgramView } from "@/lib/server/program-view";
import { stagePhase, type StagePhase } from "@/lib/stage-phase";

export type DashStageStatus = StagePhase;

export type DashStage = {
  title: string;
  /** In the program's currency. */
  amountFiat: number;
  amountUsdc: number;
  status: DashStageStatus;
  /** Steward signatures collected on the pending approval. */
  signers: number;
  /** Who signed it (steward G-addresses, already public on the program). */
  signerAddresses: string[];
  /** When the collected signatures expire (pending approval only): the one real deadline a stage has. */
  approvalExpiresAt: string | null;
  objections: number;
  donors: number;
  releaseTxHash: string | null;
  invoiceUrl: string | null;
  /** Request details (steward address, note, time) once the stage is requested. */
  requestedBy: string | null;
  requestedAt: string | null;
  note: string;
  releasedAt: string | null;
  /** The report after release: paid receipts and work photos, for the viewer. */
  report: { note: string; createdAt: string; receipts: { url: string; name: string }[]; photos: { url: string; name: string }[] } | null;
};

export type DashProgram = {
  id: string;
  name: string;
  worshipType: string;
  country: CountryCode;
  currency: Currency;
  city: string;
  description: string;
  targetFiat: number;
  /** In escrow now plus everything already released. */
  raisedUsdc: number;
  totalUsdc: number;
  donations: number;
  approvalsTarget: number;
  stewards: string[];
  approverAccount: string;
  escrowContractId: string;
  payoutAccount: string;
  createdAt: string;
  /** On-chain donations: amount, time and tx only (receipt codes stay private). */
  donationList: { amountUsdc: number; createdAt: string; txHash: string }[];
  stages: DashStage[];
};

export type DashPayout = {
  programId: string;
  programName: string;
  stageTitle: string;
  date: string;
  fiatAmount: number;
  fiatCurrency: Currency;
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
    /** USDC settled by completed payouts, across every currency. */
    paidUsdc: number;
    /** Local currency paid by completed payouts, one entry per currency (never summed across currencies). */
    paidFiat: { currency: Currency; amount: number }[];
    deposits: number;
    objections: number;
    stagesOnHold: number;
  };
  programs: DashProgram[];
  payouts: DashPayout[];
};

const PAID = ["completed", "success"];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Completed payouts per currency, in the order of the country table (rupiah first). Never sums across currencies. */
export function paidByCurrency(payouts: Pick<DashPayout, "status" | "fiatAmount" | "fiatCurrency">[]): { currency: Currency; amount: number }[] {
  const paid = payouts.filter((p) => PAID.includes(p.status));
  return COUNTRIES.flatMap(({ currency }) => {
    const of = paid.filter((p) => p.fiatCurrency === currency);
    return of.length ? [{ currency, amount: round2(of.reduce((sum, p) => sum + p.fiatAmount, 0)) }] : [];
  });
}

/** "Rp 161.536", or "Rp 161.536 + RM 44.30" across currencies; "Rp 0" when nothing is paid yet. */
export const formatPaid = (list: { currency: Currency; amount: number }[]) =>
  list.length ? list.map((x) => formatFiat(x.amount, x.currency)).join(" + ") : formatFiat(0, "IDR");

/** True when every amount is in rupiah (or there is none yet), so copy can keep saying "rupiah". */
export const allRupiah = (list: { currency: Currency }[]) => list.every((x) => x.currency === "IDR");

export function buildDashboard(views: ProgramView[]): DashboardData {
  const programs: DashProgram[] = views.map(({ program: p, escrow, stages, donations }) => {
    const dashStages = p.stages.map((s, i): DashStage => {
      const v = stages[i];
      return {
        title: s.title,
        amountFiat: s.amountFiat,
        amountUsdc: s.amountUsdc,
        status: stagePhase(v),
        signers: v.state?.approval?.signers.length ?? 0,
        signerAddresses: v.state?.approval?.signers ?? [],
        approvalExpiresAt: v.state?.approval?.expiresAt ?? null,
        objections: v.objections?.objections ?? 0,
        donors: v.objections?.donors ?? 0,
        releaseTxHash: v.state?.releaseTxHash ?? null,
        invoiceUrl: v.state?.invoice.url ?? null,
        requestedBy: v.state?.requestedBy ?? null,
        requestedAt: v.state?.requestedAt ?? null,
        note: v.state?.note ?? "",
        releasedAt: v.state?.releasedAt ?? null,
        report: v.report
          ? {
              note: v.report.note,
              createdAt: v.report.createdAt,
              receipts: v.report.receipts.map(({ url, name }) => ({ url, name })),
              photos: v.report.photos.map(({ url, name }) => ({ url, name })),
            }
          : null,
      };
    });
    const released = dashStages.reduce((sum, s) => sum + (s.status === "released" ? s.amountUsdc : 0), 0);
    return {
      id: p.id,
      name: p.name,
      worshipType: p.worshipType,
      country: p.country,
      currency: p.currency,
      city: p.city,
      description: p.description,
      targetFiat: p.targetFiat,
      raisedUsdc: round2((escrow?.balanceUsdc ?? 0) + released),
      totalUsdc: round2(p.stages.reduce((sum, s) => sum + s.amountUsdc, 0)),
      donations: donations.length,
      approvalsTarget: p.approvalsTarget,
      stewards: p.stewards,
      approverAccount: p.approverAccount,
      escrowContractId: p.escrowContractId,
      payoutAccount: p.payoutAccount,
      createdAt: p.createdAt,
      donationList: donations.map((d) => ({ amountUsdc: d.amountUsdc, createdAt: d.createdAt, txHash: d.txHash })),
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
            fiatCurrency: (pay.fiatCurrency as Currency) || p.currency,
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
  const paid = payouts.filter((p) => PAID.includes(p.status));
  return {
    totals: {
      programs: programs.length,
      heldUsdc: round2(views.reduce((sum, v) => sum + (v.escrow?.balanceUsdc ?? 0), 0)),
      releasedUsdc: round2(allStages.reduce((sum, s) => sum + (s.status === "released" ? s.amountUsdc : 0), 0)),
      paidUsdc: round2(paid.reduce((sum, p) => sum + p.settlementUsdc, 0)),
      paidFiat: paidByCurrency(payouts),
      // Registered deposits = registry leaf count, the same for every stage of a program.
      deposits: views.reduce((sum, v) => sum + (v.stages[0]?.objections?.donors ?? 0), 0),
      objections: allStages.reduce((sum, s) => sum + s.objections, 0),
      stagesOnHold: allStages.filter((s) => s.status === "held").length,
    },
    programs,
    payouts,
  };
}
