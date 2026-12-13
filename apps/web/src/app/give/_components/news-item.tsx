"use client";

import Link from "next/link";
import { expert } from "@/lib/config";
import type { FeedEvent } from "@/lib/feed";
import { fmtDate, type T } from "@/lib/i18n";
import { faith, formatIdr, formatUsdc } from "@/lib/program";

// A news item for donors, from recorded events only (requests with invoices, approvals, releases, payouts, new programs).

export const isNews = (e: FeedEvent) => e.type !== "donation";

export function NewsItem({ e, t, locale }: { e: FeedEvent; t: T; locale: string }) {
  const stage = e.stage !== null ? ` · ${t("stage", "tahap")} ${e.stage + 1}` : "";
  let kind = "";
  let title = "";
  let body: React.ReactNode = null;
  switch (e.type) {
    case "program":
      kind = "new";
      title = t(`New program: ${e.programName}`, `Program baru: ${e.programName}`);
      break;
    case "requested":
      kind = "report";
      title = t(`Release requested: ${e.stageTitle}`, `Pencairan diajukan: ${e.stageTitle}`);
      body = (
        <>
          <p>
            {formatIdr(e.amountIdr)}. {e.note && `“${e.note}” `}
            {t("Donors can object anonymously while the stewards sign.", "Donatur bisa mengajukan keberatan anonim selama pengurus menandatangani.")}
          </p>
          <p>
            <a className="link-quiet" href={e.invoiceUrl} target="_blank" rel="noreferrer">
              {t("See the invoice", "Lihat nota")}
            </a>
          </p>
        </>
      );
      break;
    case "approved":
      title = t(`Approved by ${e.signers} stewards: ${e.stageTitle}`, `Disetujui ${e.signers} pengurus: ${e.stageTitle}`);
      break;
    case "released":
      kind = "out";
      title = t(`${formatUsdc(e.amountUsdc)} released: ${e.stageTitle}`, `${formatUsdc(e.amountUsdc)} dicairkan: ${e.stageTitle}`);
      body = e.txHash && (
        <p>
          <a className="link-quiet" href={expert.tx(e.txHash)} target="_blank" rel="noreferrer">
            {t("Release on Stellar", "Pencairan di Stellar")}
          </a>
        </p>
      );
      break;
    case "payout":
      kind = "out";
      title = t(`${formatIdr(e.fiatAmount)} paid out in rupiah`, `${formatIdr(e.fiatAmount)} dibayarkan dalam rupiah`);
      body = <p>{e.mock ? t("Simulated rupiah settlement (payout sandbox down); the USDC transfer is real.", "Penyelesaian rupiah disimulasikan (sandbox pembayaran mati); transfer USDC-nya nyata.") : e.status}</p>;
      break;
    case "donation":
      kind = "new";
      title = t(`Donation of ${formatUsdc(e.amountUsdc)}`, `Donasi ${formatUsdc(e.amountUsdc)}`);
      break;
  }
  return (
    <li className={`news${kind ? ` news-${kind}` : ""}`}>
      <p className="news-meta">
        <Link href={`/programs/${e.programId}`}>{e.programName}</Link> · {faith(e.worshipType).label} · {fmtDate(e.at, locale)}
      </p>
      <p className="news-title">{title}</p>
      {e.type !== "program" && (
        <p className="news-ref subtle">
          {e.programName}
          {stage}
        </p>
      )}
      {body && <div className="news-body">{body}</div>}
    </li>
  );
}
