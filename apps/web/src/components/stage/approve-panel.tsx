"use client";

import { signTransaction } from "@stellar/freighter-api";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { expert, publicConfig, shortId } from "@/lib/config";
import { formatIdr, formatUsdc, type PendingApproval, type Stage } from "@/lib/program";

type Props = {
  programId: string;
  index: number;
  stage: Stage;
  steward: string;
  approvalsTarget: number;
  payoutAccount: string;
  invoiceUrl: string;
  pending: PendingApproval | null;
  held: boolean;
};

const CONFIRM_WORD = "APPROVE";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", body: JSON.stringify(body) });
  const json = await res.json();
  return { ok: res.ok, status: res.status, json };
}

export function ApprovePanel({ programId, index, stage, steward, approvalsTarget, payoutAccount, invoiceUrl, pending, held }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [checked, setChecked] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/programs/${programId}/stages/${index}/approval`;
  const signers = pending?.signers ?? [];
  const alreadySigned = signers.includes(steward);

  async function signOnce(rebuild: boolean): Promise<"done" | "expired"> {
    setBusy("Preparing the approval…");
    const started = await post(base, { steward, rebuild });
    if (!started.ok) throw new Error(started.json.error);
    setBusy("Confirm in Freighter…");
    const signed = await signTransaction(started.json.approval.xdr, { networkPassphrase: publicConfig.networkPassphrase, address: steward });
    if (signed.error) throw new Error(signed.error.message ?? "Freighter did not sign");
    setBusy("Recording your signature…");
    const res = await post(`${base}/sign`, { steward, signedXdr: signed.signedTxXdr });
    if (res.status === 410) return "expired";
    if (!res.ok) throw new Error(res.json.error);
    setNotice(
      res.json.submitted
        ? "Approved on Stellar by 2 of 3 stewards. The stage is being released."
        : "Your signature is recorded. One more steward needs to sign.",
    );
    return "done";
  }

  async function approve() {
    setError(null);
    setNotice(null);
    try {
      if ((await signOnce(false)) === "expired") {
        setNotice("The approval expired, so it was rebuilt. Every steward signs again, starting with you.");
        if ((await signOnce(true)) === "expired") throw new Error("The approval expired again. Please retry.");
      }
      setConfirming(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <p className="font-medium">
        Steward approval: {signers.length} of {approvalsTarget} signed
      </p>
      {signers.length > 0 && (
        <p className="text-muted-foreground">Signed by {signers.map((s) => (s === steward ? "you" : shortId(s))).join(", ")}.</p>
      )}
      {notice && <p>{notice}</p>}
      {error && <p className="text-destructive">{error}</p>}

      {held ? (
        <p className="text-destructive">Approval is blocked while this stage is on hold.</p>
      ) : alreadySigned ? (
        <p className="text-muted-foreground">You have signed. Waiting for another steward.</p>
      ) : !confirming ? (
        <Button onClick={() => setConfirming(true)}>Review and approve</Button>
      ) : (
        <div className="flex flex-col gap-3 rounded-lg border-2 border-destructive/40 p-3">
          <p className="font-medium">You are approving a release of funds</p>
          <ul className="list-disc pl-5">
            <li>
              Stage {index + 1}: {stage.title}
            </li>
            <li>
              {formatUsdc(stage.amountUsdc)} ({formatIdr(stage.amountIdr)}) leaves the escrow for the payout account{" "}
              <a className="font-mono underline" href={expert.account(payoutAccount)} target="_blank" rel="noreferrer">
                {shortId(payoutAccount)}
              </a>
              , then is paid out in rupiah.
            </li>
            <li>
              Once {approvalsTarget} stewards sign, it is submitted to Stellar and cannot be undone.
            </li>
          </ul>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1" />
            <span>
              I checked the{" "}
              <a className="underline" href={invoiceUrl} target="_blank" rel="noreferrer">
                invoice
              </a>{" "}
              and the work for this stage.
            </span>
          </label>
          <label className="flex flex-col gap-1">
            Type {CONFIRM_WORD} to continue
            <input className="rounded-lg border bg-background px-3 py-2 font-mono" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={approve} disabled={!checked || typed.trim() !== CONFIRM_WORD || !!busy}>
              {busy ?? "Sign approval with Freighter"}
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={!!busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
