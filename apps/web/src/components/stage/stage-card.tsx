"use client";

import type { ReactNode } from "react";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { expert, shortId } from "@/lib/config";
import { formatIdr, formatUsdc, type Stage } from "@/lib/program";
import type { StageView } from "@/lib/server/program-view";
import { ApprovePanel } from "./approve-panel";
import { ObjectPanel } from "./object-panel";
import { PayoutPanel, RetryRelease } from "./payout-panel";
import { RequestStageForm } from "./request-stage-form";

export type StageCardProps = {
  programId: string;
  index: number;
  stage: Stage;
  view: StageView;
  stewards: string[];
  approvalsTarget: number;
  payoutAccount: string;
  /** Earlier stage released (or this is stage 1), so this one may be requested. */
  canRequest: boolean;
  /** Slots for the objection, approval and payout panels. */
  children?: ReactNode;
};

const LABEL: Record<string, string> = {
  funding: "Not requested",
  requested: "Objections open",
  approved: "Approved, releasing",
  released: "Released",
  disputed: "On hold",
};

// Same pills as the dashboard and /lookup.
const PILL: Record<string, string> = {
  released: "pill-released",
  requested: "pill-pending",
  approved: "pill-pending",
  disputed: "pill-held",
};

const TxLink = ({ hash, children }: { hash: string; children: ReactNode }) => (
  <a className="underline" href={expert.tx(hash)} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function StageCard({ programId, index, stage, view, stewards, approvalsTarget, payoutAccount, canRequest, children }: StageCardProps) {
  const steward = useStewardWallet();
  const isSteward = !!steward.address && stewards.includes(steward.address);
  const { state, objections } = view;
  const label = view.status === "funding" && state ? state.status : view.status;

  return (
    <li className="flex flex-col gap-3 rounded-[14px] border bg-[var(--bg)] p-4">
      <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="font-medium">
            {index + 1}. {stage.title}
          </p>
          <p className="whitespace-nowrap text-sm text-muted-foreground">
            {formatIdr(stage.amountIdr)} · {formatUsdc(stage.amountUsdc)}
          </p>
        </div>
        <span className={`pill shrink-0 ${PILL[label] ?? "pill-locked"}`}>{LABEL[label] ?? label}</span>
      </div>

      {state && (
        <div className="flex flex-col gap-1 text-sm">
          <p>
            Requested by steward <span className="font-mono">{shortId(state.requestedBy)}</span>
            {state.note && <>: {state.note}</>}
          </p>
          <p className="flex flex-wrap gap-x-3">
            <a className="underline" href={state.invoice.url} target="_blank" rel="noreferrer">
              Invoice ({state.invoice.name})
            </a>
            <TxLink hash={state.windowTxHash}>Objections opened</TxLink>
            {state.evidenceTxHash && <TxLink hash={state.evidenceTxHash}>Invoice recorded on escrow</TxLink>}
            {state.approveTxHash && <TxLink hash={state.approveTxHash}>Approved 2 of 3</TxLink>}
            {state.releaseTxHash && <TxLink hash={state.releaseTxHash}>Released</TxLink>}
          </p>
        </div>
      )}

      {state && objections && (
        <div className={`rounded-lg p-3 text-sm ${objections.held ? "pill-held" : "bg-card"}`}>
          <p className="font-medium">
            {objections.objections} verified objection{objections.objections === 1 ? "" : "s"} from {objections.donors} donor
            {objections.donors === 1 ? "" : "s"}
          </p>
          {state.status === "requested" ? (
            <p>
              {objections.held
                ? "On hold: objections reached a third of donors, so stewards cannot approve this stage."
                : `Approval is blocked if objections reach a third of donors (${Math.max(1, Math.ceil(objections.donors / 3))}).`}
            </p>
          ) : (
            <p className="text-muted-foreground">Objections closed when the stage was approved.</p>
          )}
        </div>
      )}

      {!state && canRequest && isSteward && <RequestStageForm programId={programId} index={index} />}
      {state?.status === "requested" && objections?.windowOpen && <ObjectPanel programId={programId} stage={index} />}
      {state?.status === "requested" && isSteward && (
        <ApprovePanel
          programId={programId}
          index={index}
          stage={stage}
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
      {children}
    </li>
  );
}
