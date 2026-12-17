"use client";

import type { ReactNode } from "react";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { expert, shortId } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { formatFiat, type Currency } from "@/lib/asean";
import { formatUsdc, type Stage } from "@/lib/program";
import type { StageView } from "@/lib/server/program-view";
import { PHASE, stagePhase } from "@/lib/stage-phase";
import { ApprovePanel } from "./approve-panel";
import { ObjectPanel } from "./object-panel";
import { PayoutPanel, RetryRelease } from "./payout-panel";
import { ReportForm, ReportView } from "./report-panel";
import { RequestStageForm } from "./request-stage-form";
import { DocLink } from "@/components/doc-viewer";

export type StageCardProps = {
  programId: string;
  index: number;
  stage: Stage;
  /** The program's currency. */
  currency: Currency;
  view: StageView;
  stewards: string[];
  approvalsTarget: number;
  payoutAccount: string;
  /** Earlier stage released (or this is stage 1), so this one may be requested. */
  canRequest: boolean;
  /** Slots for the objection, approval and payout panels. */
  children?: ReactNode;
};

const TxLink = ({ hash, children }: { hash: string; children: ReactNode }) => (
  <a className="underline" href={expert.tx(hash)} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function StageCard({ programId, index, stage, currency, view, stewards, approvalsTarget, payoutAccount, canRequest, children }: StageCardProps) {
  const steward = useStewardWallet();
  const { t } = useLang();
  const isSteward = !!steward.address && stewards.includes(steward.address);
  const { state, objections } = view;
  const phase = PHASE[stagePhase(view)];

  return (
    <li id={`stage-${index + 1}`} className="flex scroll-mt-20 flex-col gap-3 rounded-[14px] border bg-[var(--bg)] p-4 target:border-[var(--ink)]">
      <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="font-medium">
            {index + 1}. {stage.title}
          </p>
          <p className="whitespace-nowrap text-sm text-muted-foreground">
            {formatFiat(stage.amountFiat, currency)} · {formatUsdc(stage.amountUsdc)}
          </p>
        </div>
        <span className={`pill shrink-0 ${phase.pill}`}>{t(phase.en, phase.id)}</span>
      </div>

      {state && (
        <div className="flex flex-col gap-1 text-sm">
          <p>
            {t("Requested by steward", "Diajukan oleh pengurus")} <span className="font-mono">{shortId(state.requestedBy)}</span>
            {state.note && <>: {state.note}</>}
          </p>
          <p className="flex flex-wrap gap-x-3">
            <DocLink className="underline" items={[{ url: state.invoice.url, name: `${t("Stage", "Tahap")} ${index + 1}: ${state.invoice.name}` }]}>
              {t("Invoice", "Nota")} ({state.invoice.name})
            </DocLink>
            <TxLink hash={state.windowTxHash}>{t("Objections opened", "Masa keberatan dibuka")}</TxLink>
            {state.evidenceTxHash && <TxLink hash={state.evidenceTxHash}>{t("Invoice recorded on escrow", "Nota tercatat di escrow")}</TxLink>}
            {state.approveTxHash && <TxLink hash={state.approveTxHash}>{t("Approved 2 of 3", "Disetujui 2 dari 3")}</TxLink>}
            {state.releaseTxHash && <TxLink hash={state.releaseTxHash}>{t("Released", "Dicairkan")}</TxLink>}
          </p>
        </div>
      )}

      {state && objections && (
        <div className={`rounded-lg p-3 text-sm ${objections.held ? "pill-held" : "bg-card"}`}>
          <p className="font-medium">
            {t(
              `${objections.objections} verified objection${objections.objections === 1 ? "" : "s"} from ${objections.donors} donor${objections.donors === 1 ? "" : "s"}`,
              `${objections.objections} keberatan terverifikasi dari ${objections.donors} donatur`,
            )}
          </p>
          {state.status === "requested" ? (
            <p>
              {objections.held
                ? t(
                    "On hold: objections reached a third of donors, so stewards cannot approve this stage.",
                    "Ditahan: keberatan mencapai sepertiga donatur, jadi pengurus tidak bisa menyetujui tahap ini.",
                  )
                : t(
                    `Approval is blocked if objections reach a third of donors (${Math.max(1, Math.ceil(objections.donors / 3))}).`,
                    `Persetujuan diblokir jika keberatan mencapai sepertiga donatur (${Math.max(1, Math.ceil(objections.donors / 3))}).`,
                  )}
            </p>
          ) : (
            <p className="text-muted-foreground">
              {t(
                `Objections closed when the stage was approved. It takes objections from a third of donors (${Math.max(1, Math.ceil(objections.donors / 3))}) to hold a stage.`,
                `Masa keberatan ditutup saat tahap disetujui. Tahap baru ditahan jika keberatan datang dari sepertiga donatur (${Math.max(1, Math.ceil(objections.donors / 3))}).`,
              )}
            </p>
          )}
        </div>
      )}

      {!state && canRequest && isSteward && <RequestStageForm programId={programId} index={index} stage={stage} currency={currency} />}
      {state?.status === "requested" && objections?.windowOpen && <ObjectPanel programId={programId} stage={index} />}
      {state?.status === "requested" && isSteward && (
        <ApprovePanel
          programId={programId}
          index={index}
          stage={stage}
          currency={currency}
          steward={steward.address!}
          approvalsTarget={approvalsTarget}
          payoutAccount={payoutAccount}
          invoiceUrl={state.invoice.url}
          pending={state.approval}
          held={!!objections?.held}
        />
      )}
      {state && (state.status === "approved" || (state.status === "released" && !state.payout)) && isSteward && (
        <RetryRelease programId={programId} index={index} />
      )}
      {state?.payout && <PayoutPanel programId={programId} index={index} payout={state.payout} />}
      {state?.status === "released" &&
        (view.report ? (
          <ReportView report={view.report} />
        ) : isSteward ? (
          <ReportForm programId={programId} index={index} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("The stewards have not posted the report (paid receipt and work photos) yet.", "Pengurus belum mengirim laporan (kwitansi lunas dan foto pengerjaan).")}
          </p>
        ))}
      {children}
    </li>
  );
}
