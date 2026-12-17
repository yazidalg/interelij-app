"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { ImportantBox, ReviewBox, Stepper } from "@/components/proto/review-box";
import { formatFiat, type Currency } from "@/lib/asean";
import { api, friendlyError } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { formatUsdc, type Stage } from "@/lib/program";

// Two steps: the invoice (and what it covers), then a review before it goes on chain. The inputs stay mounted on the
// review step, so the form still posts them. The objection window has no timer: it stays open until the stewards
// approve, which the review says plainly.
export function RequestStageForm({ programId, index, stage, currency }: { programId: string; index: number; stage: Stage; currency: Currency }) {
  const router = useRouter();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reviewing) return setReviewing(true);
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      await api(`/api/programs/${programId}/stages/${index}/request`, { method: "POST", body: form });
      router.refresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">{t("Request this stage", "Ajukan tahap ini")}</p>
      <Stepper steps={[t("Invoice", "Nota"), t("Review", "Periksa")]} at={reviewing ? 1 : 0} />
      <div className="flex flex-col gap-2" hidden={reviewing}>
        <p className="text-sm text-muted-foreground">
          {t(
            "Upload the invoice. Donors can then object anonymously before the stewards approve.",
            "Unggah nota. Donatur lalu bisa mengajukan keberatan anonim sebelum pengurus menyetujui.",
          )}
        </p>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("Invoice (PDF, PNG or JPEG, up to 5 MB)", "Nota (PDF, PNG atau JPEG, maks. 5 MB)")}
          <input
            name="invoice"
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            required
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full text-sm font-normal file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium"
          />
        </label>
        <textarea
          name="note"
          rows={2}
          placeholder={t("What the invoice covers", "Isi nota ini untuk apa")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="rounded-lg border bg-background px-3 py-2 text-base sm:text-sm"
        />
      </div>
      {reviewing && (
        <>
          <ReviewBox
            title={t("Review your request", "Periksa pengajuan Anda")}
            rows={[
              [t("Stage", "Tahap"), `${index + 1}. ${stage.title}`],
              [t("Amount", "Jumlah"), `${formatFiat(stage.amountFiat, currency)} · ${formatUsdc(stage.amountUsdc)}`],
              [t("Invoice", "Nota"), file?.name ?? "-"],
              ...(note.trim() ? [[t("Covers", "Untuk"), note.trim()] as [string, string]] : []),
              [t("Objection window", "Masa keberatan"), t("Open until 2 of 3 stewards approve", "Dibuka sampai 2 dari 3 pengurus menyetujui")],
            ]}
          />
          <ImportantBox
            title={t("Important", "Penting")}
            items={[
              t("The invoice becomes public on the program page and is recorded on the escrow.", "Nota menjadi publik di halaman program dan dicatat di escrow."),
              t("Donors can object anonymously; a third of donors objecting holds the stage.", "Donatur bisa berkeberatan secara anonim; keberatan dari sepertiga donatur menahan tahap."),
              t("No money moves yet: release needs 2 of 3 steward signatures.", "Belum ada uang yang berpindah: pencairan perlu tanda tangan 2 dari 3 pengurus."),
            ]}
          />
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {reviewing && (
          <Button type="button" size="lg" variant="outline" onClick={() => setReviewing(false)} disabled={busy}>
            {t("Back", "Kembali")}
          </Button>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy
            ? t("Uploading and opening objections on Stellar…", "Mengunggah dan membuka masa keberatan di Stellar…")
            : reviewing
              ? t("Request stage", "Ajukan tahap")
              : t("Review request", "Periksa pengajuan")}
        </Button>
      </div>
    </form>
  );
}
