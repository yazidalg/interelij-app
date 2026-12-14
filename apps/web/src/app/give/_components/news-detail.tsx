"use client";

import Link from "next/link";
import { Icon } from "@/components/proto/icon";
import { expert, shortId } from "@/lib/config";
import type { DashProgram } from "@/lib/dashboard";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import type { FeedEvent } from "@/lib/feed";
import { fmtDate, type T } from "@/lib/i18n";
import { formatFiat } from "@/lib/asean";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import { PHASE, holdThreshold } from "@/lib/stage-phase";
import { DocLink } from "@/components/doc-viewer";
import { ReportThumbs } from "@/components/stage/report-panel";

// The right-hand detail of a news item (list on the left, details on the right, like a job board): what happened,
// the stage's key numbers, every stage of the program, the money raised, and the Stellar proof. Real data only.

const KIND: Record<FeedEvent["type"], [string, string]> = {
  program: ["New program", "Program baru"],
  donation: ["Donation", "Donasi"],
  requested: ["Release requested", "Pencairan diajukan"],
  approved: ["Approved by stewards", "Disetujui pengurus"],
  released: ["Released from escrow", "Dicairkan dari escrow"],
  payout: ["Paid out in rupiah", "Dibayarkan dalam rupiah"],
  report: ["Report posted", "Laporan dikirim"],
};

function explain(e: FeedEvent, t: T): string {
  switch (e.type) {
    case "program":
      return t(
        "A board registered this program. Donations wait in its escrow and are released stage by stage after 2 of 3 stewards sign.",
        "Dewan pengurus mendaftarkan program ini. Donasi menunggu di escrow dan dicairkan per tahap setelah 2 dari 3 pengurus menandatangani.",
      );
    case "requested":
      return t(
        "A steward requested this stage with an invoice. While the request is open, donors can object anonymously; a third of donors objecting holds the stage.",
        "Seorang pengurus mengajukan tahap ini dengan nota. Selama pengajuan terbuka, donatur bisa mengajukan keberatan anonim; jika sepertiga donatur keberatan, tahap ditahan.",
      );
    case "approved":
      return t(
        "Two of the three stewards signed the approval on Stellar. The escrow now releases the stage to the payout account.",
        "Dua dari tiga pengurus menandatangani persetujuan di Stellar. Escrow kini mencairkan tahap ini ke rekening pembayaran.",
      );
    case "released":
      return t(
        `The escrow sent this stage's USDC to the payout account, which pays the invoice in ${currencyWord(e.currency)}.`,
        `Escrow mengirim USDC tahap ini ke rekening pembayaran, yang lalu membayar nota dalam ${currencyWord(e.currency)}.`,
      );
    case "payout":
      return e.mock
        ? t(
            `The ${currencyWord(e.fiatCurrency)} leg is simulated while the payout provider's sandbox is down; the USDC transfer to it is real.`,
            `Bagian ${currencyWord(e.fiatCurrency)} disimulasikan selama sandbox penyedia pembayaran mati; transfer USDC ke sana nyata.`,
          )
        : t(`The payout provider paid the invoice in ${currencyWord(e.fiatCurrency)}.`, `Penyedia pembayaran membayar nota dalam ${currencyWord(e.fiatCurrency)}.`);
    case "donation":
      return t("An anonymous donation reached the escrow.", "Sebuah donasi anonim masuk ke escrow.");
    case "report":
      return t(
        "The stewards posted the paid receipt and photos of the work for this stage, so donors can see how the money was used.",
        "Pengurus mengirim kwitansi lunas dan foto pengerjaan tahap ini, agar donatur bisa melihat penggunaan dananya.",
      );
  }
}

export function NewsDetail({ e, program, t, locale, onClose }: { e: FeedEvent; program: DashProgram | null; t: T; locale: string; onClose?: () => void }) {
  const profile = useDonorProfile();
  const stage = program && e.stage !== null ? program.stages[e.stage] : null;
  const following = profile.follows.includes(e.programId);
  const tx = "txHash" in e ? e.txHash : null;
  const pct = program?.totalUsdc ? Math.min(100, Math.round((program.raisedUsdc / program.totalUsdc) * 100)) : 0;
  const f = faith(e.worshipType);
  // All of the program's invoices, starting from this event's, so the viewer can move between them.
  const docs = program
    ? program.stages.flatMap((x, k) => (x.invoiceUrl ? [{ url: x.invoiceUrl, name: `${t("Stage", "Tahap")} ${k + 1}: ${x.title}` }] : []))
    : e.type === "requested"
      ? [{ url: e.invoiceUrl, name: e.stageTitle ?? "" }]
      : [];

  return (
    <article className="nd" aria-label={t("News details", "Detail kabar")}>
      <header className="nd-head">
        {onClose && (
          <button type="button" className="icon-btn nd-close" onClick={onClose} aria-label={t("Close", "Tutup")}>
            <Icon name="close" />
          </button>
        )}
        <p className="nd-kind">
          {e.type === "payout" && e.fiatCurrency !== "IDR"
            ? t(`Paid out in ${e.fiatCurrency}`, `Dibayarkan dalam ${e.fiatCurrency}`)
            : t(...KIND[e.type])}
        </p>
        <h2>
          {e.programName}
          {e.stageTitle && <span> · {t("Stage", "Tahap")} {(e.stage ?? 0) + 1}</span>}
        </h2>
        <p className="nd-sub">
          {f.label} · {e.city} · {fmtDate(e.at, locale, true)}
        </p>
        {stage && (
          <dl className="nd-facts">
            <div>
              <dt>{t("Amount", "Jumlah")}</dt>
              <dd>
                {formatFiat(stage.amountFiat, e.currency)}
                <span>{formatUsdc(stage.amountUsdc)}</span>
              </dd>
            </div>
            <div>
              <dt>{t("Stage status", "Status tahap")}</dt>
              <dd>{t(PHASE[stage.status].en, PHASE[stage.status].id)}</dd>
            </div>
            <div>
              <dt>{t("Objections", "Keberatan")}</dt>
              <dd>
                {stage.objections} / {holdThreshold(stage.donors)}
                <span>{t(`to hold · ${stage.donors} donors`, `untuk menahan · ${stage.donors} donatur`)}</span>
              </dd>
            </div>
            <div>
              <dt>{t("Approvals", "Persetujuan")}</dt>
              <dd>
                {stage.status === "released" || stage.status === "approved" ? program!.approvalsTarget : stage.signers} / {program!.approvalsTarget}
              </dd>
            </div>
          </dl>
        )}
      </header>

      <div className="nd-body">
        <section>
          <h3>{t("What happened", "Yang terjadi")}</h3>
          <p>{explain(e, t)}</p>
          {(e.type === "requested" || e.type === "report") && e.note && <p className="nd-quote">“{e.note}”</p>}
          {e.type === "requested" && (
            <p>
              <DocLink className="link-quiet" items={docs} index={Math.max(0, docs.findIndex((d) => d.url === e.invoiceUrl))}>
                {t("See the invoice", "Lihat nota")} →
              </DocLink>
            </p>
          )}
        </section>

        {stage?.report && (
          <section>
            <h3>{t("Proof of the work", "Bukti pengerjaan")}</h3>
            <ReportThumbs report={stage.report} />
          </section>
        )}

        {program && (
          <section>
            <h3>
              {t("Stages", "Tahap")} <span className="subtle">({program.stages.length})</span>
            </h3>
            <ol className="nd-stages">
              {program.stages.map((s, i) => (
                <li key={i} className={i === e.stage ? "is-on" : ""}>
                  <span className="stage-no">{i + 1}</span>
                  <span className="nd-stage-name">
                    {s.title}
                    <span className="subtle">{formatFiat(s.amountFiat, e.currency)}</span>
                  </span>
                  <span className={`pill ${PHASE[s.status].pill}`}>{t(PHASE[s.status].en, PHASE[s.status].id)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {program && (
          <section>
            <h3>{t("Money raised", "Dana terkumpul")}</h3>
            <div className="hrow-bar">
              <span className="bar">
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="mono">{pct}%</span>
            </div>
            <p className="subtle">
              {formatUsdc(program.raisedUsdc)} {t("of", "dari")} {formatUsdc(program.totalUsdc)} · {program.donations} {t("donations", "donasi")}
            </p>
            <div className="stage-actions">
              {program.raisedUsdc < program.totalUsdc && (
                <Link className="btn btn-primary btn-sm" href={`/programs/${e.programId}#donate`}>
                  {t("Donate", "Donasi")}
                </Link>
              )}
              <Link className="btn btn-quiet btn-sm" href={`/programs/${e.programId}${e.stage !== null ? `#stage-${e.stage + 1}` : ""}`}>
                {t("Open program", "Buka program")}
              </Link>
              <button
                className={`btn btn-quiet btn-sm${following ? " is-on" : ""}`}
                type="button"
                aria-pressed={following}
                onClick={() => saveProfile({ follows: following ? profile.follows.filter((x) => x !== e.programId) : [...profile.follows, e.programId] })}
              >
                <Icon name={following ? "approvals" : "plus"} />
                {following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
              </button>
            </div>
          </section>
        )}

        <section>
          <h3>{t("Proof on Stellar", "Bukti di Stellar")}</h3>
          <ul className="nd-proof">
            {tx && (
              <li>
                <span>{t("This event's transaction", "Transaksi kabar ini")}</span>
                <a className="mono" href={expert.tx(tx)} target="_blank" rel="noreferrer">
                  {shortId(tx)}
                </a>
              </li>
            )}
            {stage?.releaseTxHash && stage.releaseTxHash !== tx && (
              <li>
                <span>{t("Release", "Pencairan")}</span>
                <a className="mono" href={expert.tx(stage.releaseTxHash)} target="_blank" rel="noreferrer">
                  {shortId(stage.releaseTxHash)}
                </a>
              </li>
            )}
            {program && (
              <li>
                <span>{t("Escrow contract", "Kontrak escrow")}</span>
                <a className="mono" href={expert.contract(program.escrowContractId)} target="_blank" rel="noreferrer">
                  {shortId(program.escrowContractId)}
                </a>
              </li>
            )}
          </ul>
        </section>
      </div>
    </article>
  );
}
