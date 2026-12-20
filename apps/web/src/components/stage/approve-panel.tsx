"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { expert, shortId } from "@/lib/config";
import { ApiError, friendlyError, postJson } from "@/lib/errors";
import { stewardSigner } from "@/lib/steward-signer";
import { useLang } from "@/lib/i18n";
import { formatFiat, type Currency } from "@/lib/asean";
import { currencyWord, formatUsdc, type PendingApproval, type Stage } from "@/lib/program";
import { DocLink } from "@/components/doc-viewer";
import { ImportantBox, ReviewBox } from "@/components/proto/review-box";
import { LogoLoader } from "@/components/ui/logo-loader";

type Props = {
  programId: string;
  index: number;
  stage: Stage;
  /** The program's currency, which the stage amount is in and the payout pays. */
  currency: Currency;
  steward: string;
  approvalsTarget: number;
  payoutAccount: string;
  invoiceUrl: string;
  pending: PendingApproval | null;
  held: boolean;
};

const CONFIRM_WORD = "APPROVE";

export function ApprovePanel({ programId, index, stage, currency, steward, approvalsTarget, payoutAccount, invoiceUrl, pending, held }: Props) {
  const router = useRouter();
  const { t } = useLang();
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
    setBusy(t("Preparing the approval…", "Menyiapkan persetujuan…"));
    const started = await postJson<{ approval: { xdr: string; preimage?: string } }>(base, { rebuild });
    setBusy(t("Confirm in Freighter (on a phone, open the Freighter app)…", "Konfirmasi di Freighter (di HP, buka aplikasi Freighter)…"));
    // Version 2 programs: sign the stewards' account authorization (the account checks the hold on Stellar).
    const { preimage } = started.approval;
    const signed = preimage
      ? { signature: await stewardSigner.signAuthEntry(preimage, steward) }
      : { signedXdr: await stewardSigner.signTransaction(started.approval.xdr, steward) };
    setBusy(
      t(
        "Recording your signature; at 2 of 3 this submits, releases and pays out (up to a minute)…",
        "Mencatat tanda tangan Anda; pada 2 dari 3 transaksi dikirim, dicairkan dan dibayarkan (hingga satu menit)…",
      ),
    );
    let res: { submitted: boolean; releaseError?: string };
    try {
      res = await postJson(`${base}/sign`, signed);
    } catch (e) {
      if (e instanceof ApiError && e.status === 410) return "expired";
      throw e;
    }
    if (res.releaseError) throw new Error(res.releaseError);
    setNotice(
      res.submitted
        ? t("Approved on Stellar by 2 of 3 stewards. The stage is being released.", "Disetujui di Stellar oleh 2 dari 3 pengurus. Tahap sedang dicairkan.")
        : t("Your signature is recorded. One more steward needs to sign.", "Tanda tangan Anda tercatat. Perlu satu pengurus lagi."),
    );
    return "done";
  }

  async function approve() {
    setError(null);
    setNotice(null);
    try {
      if ((await signOnce(false)) === "expired") {
        setNotice(
          t(
            "This approval expired before enough stewards signed, so it was rebuilt. Every steward signs again, starting with you now.",
            "Persetujuan ini kedaluwarsa sebelum cukup pengurus menandatangani, jadi dibuat ulang. Semua pengurus menandatangani lagi, dimulai dari Anda sekarang.",
          ),
        );
        if ((await signOnce(true)) === "expired") throw new Error(t("The approval expired again. Please retry.", "Persetujuan kedaluwarsa lagi. Silakan ulangi."));
      }
      setConfirming(false);
      router.refresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <p className="font-medium">
        {t(`Steward approval: ${signers.length} of ${approvalsTarget} signed`, `Persetujuan pengurus: ${signers.length} dari ${approvalsTarget} sudah tanda tangan`)}
      </p>
      {signers.length > 0 && (
        <p className="text-muted-foreground">
          {t("Signed by", "Ditandatangani oleh")} {signers.map((s) => (s === steward ? t("you", "Anda") : shortId(s))).join(", ")}.
        </p>
      )}
      {notice && <p>{notice}</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      {held ? (
        <p className="text-destructive">{t("Approval is blocked while this stage is on hold.", "Persetujuan diblokir selama tahap ini ditahan.")}</p>
      ) : alreadySigned ? (
        <p className="text-muted-foreground">{t("You have signed. Waiting for another steward.", "Anda sudah tanda tangan. Menunggu pengurus lain.")}</p>
      ) : !confirming ? (
        <Button onClick={() => setConfirming(true)}>{t("Review and approve", "Periksa dan setujui")}</Button>
      ) : (
        <div className="flex flex-col gap-3">
          <ReviewBox
            title={t("You are approving a release of funds", "Anda menyetujui pencairan dana")}
            rows={[
              [t("Stage", "Tahap"), `${index + 1}. ${stage.title}`],
              [t("Amount", "Jumlah"), `${formatFiat(stage.amountFiat, currency)} · ${formatUsdc(stage.amountUsdc)}`],
              [
                t("To the payout account", "Ke rekening pembayaran"),
                <a key="payout" className="font-mono underline" href={expert.account(payoutAccount)} target="_blank" rel="noreferrer">
                  {shortId(payoutAccount)}
                </a>,
              ],
              [t("Signatures", "Tanda tangan"), t(`${signers.length} of ${approvalsTarget}, yours next`, `${signers.length} dari ${approvalsTarget}, berikutnya Anda`)],
            ]}
          />
          <ImportantBox
            title={t("Important", "Penting")}
            items={[
              t(`The USDC is then paid out in ${currencyWord(currency)} to the vendor.`, `USDC lalu dibayarkan dalam ${currencyWord(currency)} ke toko.`),
              t(
                `Once ${approvalsTarget} stewards sign, it is submitted to Stellar and cannot be undone.`,
                `Setelah ${approvalsTarget} pengurus menandatangani, transaksi dikirim ke Stellar dan tidak bisa dibatalkan.`,
              ),
              t("Collected signatures expire after a while; an expired approval is rebuilt and signed again.", "Tanda tangan yang terkumpul kedaluwarsa setelah beberapa waktu; persetujuan yang kedaluwarsa dibuat ulang dan ditandatangani lagi."),
            ]}
          />
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1" />
            <span>
              {t("I checked the", "Saya sudah memeriksa")}{" "}
              <DocLink className="underline" items={[{ url: invoiceUrl, name: `${t("Stage", "Tahap")} ${index + 1}: ${stage.title}` }]}>
                {t("invoice", "nota")}
              </DocLink>{" "}
              {t("and the work for this stage.", "dan pekerjaan untuk tahap ini.")}
            </span>
          </label>
          <label className="flex flex-col gap-1">
            {t(`Type ${CONFIRM_WORD} to continue`, `Ketik ${CONFIRM_WORD} untuk melanjutkan`)}
            <input className="rounded-lg border bg-background px-3 py-2 font-mono text-base" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={approve} disabled={!checked || typed.trim() !== CONFIRM_WORD || !!busy}>
              {busy && <LogoLoader inline size={16} />}
              {busy ?? t("Sign approval with Freighter", "Tanda tangani dengan Freighter")}
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={!!busy}>
              {t("Cancel", "Batal")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
