// Events for the steward activity log and the donor news feed, built only from recorded data: program creation,
// on-chain donations, stage requests, approvals, releases and payouts. Nothing here identifies a donor (no receipt
// codes, wallets or cities). Objections have no timestamps in the public view, so they show as counts elsewhere.
import type { Currency } from "@/lib/asean";
import type { ProgramView } from "@/lib/server/program-view";

export type FeedEvent = {
  at: string;
  programId: string;
  programName: string;
  worshipType: string;
  city: string;
  /** The program's currency, for stage amounts. */
  currency: Currency;
  /** Zero-based stage index, when the event is about a stage. */
  stage: number | null;
  stageTitle: string | null;
} & (
  | { type: "program" }
  | { type: "donation"; amountUsdc: number; txHash: string }
  | { type: "requested"; by: string; note: string; invoiceUrl: string; amountFiat: number }
  | { type: "approved"; txHash: string | null; signers: number }
  | { type: "released"; txHash: string | null; amountFiat: number; amountUsdc: number }
  | { type: "payout"; fiatAmount: number; fiatCurrency: Currency; status: string; mock: boolean; txHash: string | null }
  | { type: "report"; note: string; files: { url: string; name: string }[] }
);

export function buildFeed(views: ProgramView[]): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const { program: p, stages, donations } of views) {
    const base = { programId: p.id, programName: p.name, worshipType: p.worshipType, city: p.city, currency: p.currency };
    out.push({ ...base, at: p.createdAt, stage: null, stageTitle: null, type: "program" });
    for (const d of donations) out.push({ ...base, at: d.createdAt, stage: null, stageTitle: null, type: "donation", amountUsdc: d.amountUsdc, txHash: d.txHash });
    stages.forEach(({ state: s, report: r }, i) => {
      if (!s) return;
      const st = { ...base, stage: i, stageTitle: p.stages[i].title };
      out.push({ ...st, at: s.requestedAt, type: "requested", by: s.requestedBy, note: s.note, invoiceUrl: s.invoice.url, amountFiat: p.stages[i].amountFiat });
      if (s.approvedAt) out.push({ ...st, at: s.approvedAt, type: "approved", txHash: s.approveTxHash, signers: p.approvalsTarget });
      if (s.releasedAt)
        out.push({ ...st, at: s.releasedAt, type: "released", txHash: s.releaseTxHash, amountFiat: p.stages[i].amountFiat, amountUsdc: p.stages[i].amountUsdc });
      if (r)
        out.push({ ...base, stage: i, stageTitle: p.stages[i].title, at: r.createdAt, type: "report", note: r.note, files: [...r.receipts, ...r.photos].map(({ url, name }) => ({ url, name })) });
      if (s.payout)
        out.push({ ...st, at: s.payout.updatedAt, type: "payout", fiatAmount: s.payout.fiatAmount, fiatCurrency: (s.payout.fiatCurrency as Currency) || p.currency, status: s.payout.status, mock: s.payout.mock, txHash: s.payout.depositTxHash });
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
