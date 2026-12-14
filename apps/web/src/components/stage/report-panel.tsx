"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type SubmitEvent } from "react";
import { DocLink, openDocs, type DocItem } from "@/components/doc-viewer";
import { Button } from "@/components/ui/button";
import { api, friendlyError } from "@/lib/errors";
import { fmtDate, useLang } from "@/lib/i18n";
import type { StageReport } from "@/lib/program";

type Files = { receipts: { url: string; name: string }[]; photos: { url: string; name: string }[] };

// After a stage is released: stewards post the paid receipt(s) and photos of the work (ReportForm); everyone sees
// them as thumbnails that open in the document viewer (ReportView). The next stage can be requested only after this.

const isImage = (f: { url: string; name: string }) => !/\.pdf($|[?#])/i.test(f.url) && !/\.pdf$/i.test(f.name);

export function reportDocs(r: Files, t: (en: string, id: string) => string): DocItem[] {
  return [
    ...r.receipts.map((f, i) => ({ url: f.url, name: `${t("Paid receipt", "Kwitansi lunas")} ${r.receipts.length > 1 ? i + 1 : ""}`.trim() })),
    ...r.photos.map((f, i) => ({ url: f.url, name: `${t("Work photo", "Foto pengerjaan")} ${i + 1}` })),
  ];
}

export function ReportThumbs({ report }: { report: Files }) {
  const { t } = useLang();
  const docs = reportDocs(report, t);
  const files = [...report.receipts, ...report.photos];
  return (
    <ul className="rp-thumbs">
      {files.map((f, i) => (
        <li key={f.url + i}>
          <button type="button" className="rp-thumb" onClick={() => openDocs(docs, i)} aria-label={docs[i].name}>
            {isImage(f) ? (
              // eslint-disable-next-line @next/next/no-img-element -- user uploads from storage
              <img src={f.url} alt="" loading="lazy" />
            ) : (
              <span className="rp-file">PDF</span>
            )}
            {i < report.receipts.length && <span className="rp-tag">{t("Receipt", "Kwitansi")}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ReportView({ report }: { report: StageReport }) {
  const { t, locale } = useLang();
  const docs = reportDocs(report, t);
  return (
    <div className="rp">
      <p className="rp-h">
        {t("Report", "Laporan")} · {fmtDate(report.createdAt, locale, true)} ·{" "}
        <DocLink items={docs} className="underline">
          {t(`See the proof (${docs.length})`, `Lihat bukti (${docs.length})`)}
        </DocLink>
      </p>
      {report.note && <p className="rp-note">{report.note}</p>}
      <ReportThumbs report={report} />
    </div>
  );
}

/** Local previews of chosen files, revoked when they change. */
function usePreviews(files: File[]) {
  const urls = useMemo(() => files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : "")), [files]);
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);
  return urls;
}

type PickProps = {
  label: string;
  hint: string;
  files: File[];
  previews: string[];
  set: (f: File[]) => void;
  accept: string;
  max: number;
  busy: boolean;
  t: (en: string, id: string) => string;
};

function FilePick({ label, hint, files, previews, set, accept, max, busy, t }: PickProps) {
  return (
    <div className="rp-pick">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-sm text-muted-foreground">{hint}</p>
      <ul className="rp-thumbs">
        {files.map((f, i) => (
          <li key={f.name + i}>
            <span className="rp-thumb">
              {previews[i] ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview of a chosen file
                <img src={previews[i]} alt="" />
              ) : (
                <span className="rp-file">PDF</span>
              )}
              <button type="button" className="rp-del" onClick={() => set(files.filter((_, j) => j !== i))} aria-label={t("Remove", "Hapus")} disabled={busy}>
                ×
              </button>
            </span>
          </li>
        ))}
        {files.length < max && (
          <li>
            <label className="rp-thumb rp-add">
              <span>+</span>
              <span className="rp-add-t">{t("Add", "Tambah")}</span>
              <input
                type="file"
                accept={accept}
                multiple
                hidden
                disabled={busy}
                onChange={(e) => {
                  set([...files, ...Array.from(e.target.files ?? [])].slice(0, max));
                  e.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
    </div>
  );
}

export function ReportForm({ programId, index }: { programId: string; index: number }) {
  const router = useRouter();
  const { t } = useLang();
  const [receipts, setReceipts] = useState<File[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const receiptPreviews = usePreviews(receipts);
  const photoPreviews = usePreviews(photos);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!receipts.length) return setError(t("Add the paid receipt.", "Tambahkan kwitansi lunas."));
    if (!photos.length) return setError(t("Add at least one photo of the work.", "Tambahkan minimal satu foto pengerjaan."));
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("note", note);
    receipts.forEach((f) => form.append("receipt", f));
    photos.forEach((f) => form.append("photo", f));
    try {
      await api(`/api/programs/${programId}/stages/${index}/report`, { method: "POST", body: form });
      router.refresh();
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">{t("Post the report for this stage", "Kirim laporan tahap ini")}</p>
      <p className="text-sm text-muted-foreground">
        {t(
          "Donors see it on the program page and in the news. The next stage can be requested once it is posted.",
          "Donatur melihatnya di halaman program dan di Kabar. Tahap berikutnya bisa diajukan setelah laporan dikirim.",
        )}
      </p>
      <FilePick
        busy={busy}
        t={t}
        label={t("Paid receipt (kwitansi lunas)", "Kwitansi lunas")}
        hint={t("Stamped or signed as paid by the store or workers. PDF or photo, up to 4.", "Dicap atau ditandatangani lunas oleh toko atau pekerja. PDF atau foto, maks. 4.")}
        files={receipts}
        previews={receiptPreviews}
        set={(f) => {
          setError(null);
          setReceipts(f);
        }}
        accept="application/pdf,image/png,image/jpeg,image/webp"
        max={4}
      />
      <FilePick
        busy={busy}
        t={t}
        label={t("Photos of the work", "Foto pengerjaan")}
        hint={t("Show the result: delivered materials, the finished roof, the event. Up to 8.", "Tunjukkan hasilnya: material yang datang, atap yang selesai, kegiatannya. Maks. 8.")}
        files={photos}
        previews={photoPreviews}
        set={(f) => {
          setError(null);
          setPhotos(f);
        }}
        accept="image/png,image/jpeg,image/webp"
        max={8}
      />
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
        placeholder={t("What was done (optional)", "Apa yang sudah dikerjakan (opsional)")}
        className="rounded-lg border bg-background px-3 py-2 text-base sm:text-sm"
        disabled={busy}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? t("Uploading the report…", "Mengunggah laporan…") : t("Post report", "Kirim laporan")}
      </Button>
    </form>
  );
}
