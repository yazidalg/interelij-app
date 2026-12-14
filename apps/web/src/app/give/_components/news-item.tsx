"use client";

import Link from "next/link";
import { expert } from "@/lib/config";
import type { FeedEvent } from "@/lib/feed";
import { fmtDate, type T } from "@/lib/i18n";
import { formatFiat } from "@/lib/asean";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import { DocLink } from "@/components/doc-viewer";

// A news item for donors, from recorded events only (requests with invoices, approvals, releases, payouts, new programs).

export const isNews = (e: FeedEvent) => e.type !== "donation";

export function NewsItem({ e, t, locale, selected, onSelect }: { e: FeedEvent; t: T; locale: string; selected?: boolean; onSelect?: () => void }) {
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
            {formatFiat(e.amountFiat, e.currency)}. {e.note && `“${e.note}” `}
            {t("Donors can object anonymously while the stewards sign.", "Donatur bisa mengajukan keberatan anonim selama pengurus menandatangani.")}
          </p>
          <p>
            <DocLink className="link-quiet" items={[{ url: e.invoiceUrl, name: `${e.programName} · ${t("Stage", "Tahap")} ${(e.stage ?? 0) + 1}` }]}>
              {t("See the invoice", "Lihat nota")}
            </DocLink>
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
      title = t(
        `${formatFiat(e.fiatAmount, e.fiatCurrency)} paid out in ${currencyWord(e.fiatCurrency)}`,
        `${formatFiat(e.fiatAmount, e.fiatCurrency)} dibayarkan dalam ${currencyWord(e.fiatCurrency)}`,
      );
      body = (
        <p>
          {e.mock
            ? t(
                `Simulated ${currencyWord(e.fiatCurrency)} settlement (payout sandbox down); the USDC transfer is real.`,
                `Penyelesaian ${currencyWord(e.fiatCurrency)} disimulasikan (sandbox pembayaran mati); transfer USDC-nya nyata.`,
              )
            : e.status}
        </p>
      );
      break;
    case "report":
      kind = "report";
      title = t(`Report posted: ${e.stageTitle}`, `Laporan dikirim: ${e.stageTitle}`);
      body = (
        <>
          {e.note && <p>“{e.note}”</p>}
          <p>
            <DocLink className="link-quiet" items={e.files.map((f, i) => ({ url: f.url, name: `${e.stageTitle} · ${i + 1}` }))}>
              {t(`See the proof (${e.files.length})`, `Lihat bukti (${e.files.length})`)}
            </DocLink>
          </p>
        </>
      );
      break;
    case "donation":
      kind = "new";
      title = t(`Donation of ${formatUsdc(e.amountUsdc)}`, `Donasi ${formatUsdc(e.amountUsdc)}`);
      break;
  }
  return (
    <li
      className={`news${kind ? ` news-${kind}` : ""}${onSelect ? " is-pick" : ""}${selected ? " is-on" : ""}`}
      // Selectable in the news page's list (details on the right); links inside still work as links.
      tabIndex={onSelect ? 0 : undefined}
      aria-current={selected ? "true" : undefined}
      onClick={onSelect && ((ev) => !(ev.target as HTMLElement).closest("a") && onSelect())}
      onKeyDown={onSelect && ((ev) => (ev.key === "Enter" || ev.key === " ") && !(ev.target as HTMLElement).closest("a") && (ev.preventDefault(), onSelect()))}
    >
      <p className="news-meta">
        <Link href={`/programs/${e.programId}`}>{e.programName}</Link> · {faith(e.worshipType).label} · {fmtDate(e.at, locale)}
      </p>
      <p className="news-title">{title}</p>
      {e.stage !== null && <p className="news-ref subtle">{`${t("Stage", "Tahap")} ${e.stage + 1}`}</p>}
      {body && <div className="news-body">{body}</div>}
    </li>
  );
}
