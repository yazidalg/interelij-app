"use client";

import type { ReactNode } from "react";
import { openDocs } from "@/components/doc-viewer";
import { StageCard } from "@/components/stage/stage-card";
import { formatFiat } from "@/lib/asean";
import { useLang, type T } from "@/lib/i18n";
import { formatUsdc } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";
import { stagePhase, type StagePhase } from "@/lib/stage-phase";
import type { Role } from "./program-detail-parts";

// "Where your money goes": one row per stage with its amount, a plain state and, once paid, the proof (receipt and
// work photos). The protection model lives in the states (held until 2 of 3 stewards sign). "See details" holds the
// full stage card (invoice, objections, approval, payout, report) and opens by itself when the viewer can act:
// donors while objections are open, stewards when a request, signature, retry or report is theirs to do.

/** A short state per stage, in plain words. Distinct from PHASE labels so the stage card's own pill stays unique. */
function stateOf(view: ProgramView, i: number, t: T): { pill: string; text: string } {
  const s = view.stages[i];
  const phase = stagePhase(s);
  const target = view.program.approvalsTarget;
  const signed = s.state?.approval?.signers.length ?? 0;
  switch (phase) {
    case "released":
      return s.report
        ? { pill: "pill-released", text: t("Paid · receipt and photos posted", "Dibayar · kwitansi dan foto diunggah") }
        : { pill: "pill-released", text: t("Paid · waiting for the receipt and photos", "Dibayar · menunggu kwitansi dan foto") };
    case "approved":
      return { pill: "pill-pending", text: t("Approved · paying out", "Disetujui · sedang dibayar") };
    case "held":
      return { pill: "pill-held", text: t("On hold · donors objected", "Ditahan · donatur berkeberatan") };
    case "objections":
      return { pill: "pill-pending", text: t("Invoice posted · donors can object", "Nota diunggah · donatur bisa berkeberatan") };
    case "approval":
      return {
        pill: "pill-pending",
        text: t(`Waiting for ${target} signatures (${signed} signed)`, `Menunggu ${target} tanda tangan (${signed} sudah)`),
      };
    default:
      return {
        pill: "pill-locked",
        text: t(`Held safely until ${target} of ${view.program.stewards.length} stewards sign`, `Ditahan aman sampai ${target} dari ${view.program.stewards.length} pengurus setuju`),
      };
  }
}

/** Open the details by themselves when the viewer has something to do in them. */
function actionable(view: ProgramView, i: number, role: Role): boolean {
  const s = view.stages[i];
  const phase: StagePhase = stagePhase(s);
  if (role !== "steward") return phase === "objections" && !!s.objections?.windowOpen;
  const canRequest = i === 0 || stagePhase(view.stages[i - 1]) === "released";
  return (
    (phase === "waiting" && canRequest) ||
    phase === "objections" ||
    phase === "approval" ||
    phase === "approved" ||
    (phase === "released" && (!s.state?.payout || !s.report))
  );
}

/** `lead`: what is happening now, above the stages; `footer`: the verifier fold, after them. */
export function MoneyPath({ view, role, lead, footer }: { view: ProgramView; role: Role; lead?: ReactNode; footer?: ReactNode }) {
  const { t } = useLang();
  const p = view.program;
  return (
    <section className="panel money-path" aria-labelledby="money-path-h">
      <header className="panel-head">
        <div>
          <p className="eyebrow">{t("Transparency", "Transparansi")}</p>
          <h2 id="money-path-h">{t("Where your money goes", "Ke mana uangmu pergi")}</h2>
          <p className="panel-sub">
            {t(
              `Paid one stage at a time, only with an invoice and ${p.approvalsTarget} of ${p.stewards.length} stewards' signatures.`,
              `Dibayar per tahap, hanya dengan nota dan tanda tangan ${p.approvalsTarget} dari ${p.stewards.length} pengurus.`,
            )}
          </p>
        </div>
      </header>
      {lead}
      <ol className="mp-list">
        {p.stages.map((stage, i) => {
          const v = view.stages[i];
          const state = stateOf(view, i, t);
          const proof = [...(v.report?.photos ?? []), ...(v.report?.receipts ?? [])];
          return (
            <li key={i} className={`mp-row${stagePhase(v) === "released" ? " is-paid" : ""}`}>
              <span className="mp-no" aria-hidden="true">
                {i + 1}
              </span>
              <div className="mp-main">
                <p className="mp-title">
                  <b>{stage.title}</b>
                  <span className="mono">{formatFiat(stage.amountFiat, p.currency)}</span>
                </p>
                <p className="mp-state">
                  <span className={`pill ${state.pill}`}>{state.text}</span>
                  <span className="subtle">{formatUsdc(stage.amountUsdc)}</span>
                </p>
                {proof.length > 0 && (
                  <ul className="mp-proof" aria-label={t("Proof of this stage", "Bukti tahap ini")}>
                    {proof.slice(0, 3).map((f, j) => (
                      <li key={f.url + j}>
                        <button
                          type="button"
                          onClick={() => openDocs(proof.map((x, k) => ({ url: x.url, name: `${t("Stage", "Tahap")} ${i + 1}: ${x.name || k + 1}` })), j)}
                          aria-label={t(`Open proof ${j + 1} of stage ${i + 1}`, `Buka bukti ${j + 1} tahap ${i + 1}`)}
                        >
                          {f.contentType.startsWith("image/") ? (
                            // eslint-disable-next-line @next/next/no-img-element -- report upload from storage
                            <img src={f.url} alt="" loading="lazy" />
                          ) : (
                            <span className="mp-doc">PDF</span>
                          )}
                        </button>
                      </li>
                    ))}
                    {proof.length > 3 && <li className="mp-more">+{proof.length - 3}</li>}
                  </ul>
                )}
                <details className="mp-details" open={actionable(view, i, role)}>
                  <summary>{t("See details", "Lihat detail")}</summary>
                  <ol>
                    <StageCard
                      programId={p.id}
                      index={i}
                      stage={stage}
                      currency={p.currency}
                      view={v}
                      stewards={p.stewards}
                      approvalsTarget={p.approvalsTarget}
                      payoutAccount={p.payoutAccount}
                      canRequest={i === 0 || view.stages[i - 1].state?.status === "released"}
                    />
                  </ol>
                </details>
              </div>
            </li>
          );
        })}
      </ol>
      {footer}
    </section>
  );
}
