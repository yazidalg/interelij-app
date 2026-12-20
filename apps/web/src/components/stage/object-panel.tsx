"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { ApiError, api, friendlyError, postJson } from "@/lib/errors";
import { notesForProgram } from "@/lib/notes";
import { ObjectionInputError, proveObjection, type Snarkjs } from "@/lib/objection";
import { decodeNote, encodeNote } from "@/lib/zk";
import { ImportantBox, ReviewBox } from "@/components/proto/review-box";
import { LogoLoader } from "@/components/ui/logo-loader";

// snarkjs's official browser bundle, served from public/zk (avoids bundling its Node polyfills).
let snarkjsPromise: Promise<Snarkjs> | null = null;
function loadSnarkjs(): Promise<Snarkjs> {
  return (snarkjsPromise ??= new Promise((resolve, reject) => {
    const w = window as unknown as { snarkjs?: Snarkjs };
    if (w.snarkjs) return resolve(w.snarkjs);
    const s = Object.assign(document.createElement("script"), { src: "/zk/snarkjs-0.7.5.min.js", async: true });
    s.onload = () => (w.snarkjs ? resolve(w.snarkjs) : reject(new Error("snarkjs did not load")));
    s.onerror = () => {
      snarkjsPromise = null;
      reject(new Error("Could not load the proving library"));
    };
    document.head.appendChild(s);
  }));
}

type Step = "idle" | "loading" | "proving" | "submitting";
const STEP_LABEL: Record<Step, [string, string]> = {
  idle: ["Prove and object", "Buktikan dan ajukan keberatan"],
  loading: ["Loading the donor list…", "Memuat daftar donatur…"],
  proving: ["Building the proof in your browser (a few seconds)…", "Membuat bukti di browser Anda (beberapa detik)…"],
  submitting: ["Verifying the proof on Stellar…", "Memverifikasi bukti di Stellar…"],
};

export function ObjectPanel({ programId, stage }: { programId: string; stage: number }) {
  const router = useRouter();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ txHash: string; count: number } | null>(null);
  const [proofMs, setProofMs] = useState<number | null>(null);

  async function object() {
    setError(null);
    const note = decodeNote(secret);
    if (!note) return setError(t("That does not look like an intereliJ secret (ijsecret-…).", "Itu bukan rahasia intereliJ (ijsecret-…)."));
    if (note.programId !== programId) return setError(t("This secret belongs to a different program.", "Rahasia ini milik program lain."));
    try {
      setStep("loading");
      const [snarkjs, tree] = await Promise.all([
        loadSnarkjs(),
        api<{ leaves: string[]; root: string }>(`/api/programs/${programId}/leaves`),
      ]);
      setStep("proving");
      const t0 = performance.now();
      const payload = await proveObjection(snarkjs, note, tree.leaves.map(BigInt), stage);
      setProofMs(Math.round(performance.now() - t0));
      if (payload.root !== tree.root) throw new Error(t("The donor list is still syncing with Stellar. Try again in a moment.", "Daftar donatur masih menyinkron dengan Stellar. Coba lagi sebentar lagi."));
      setStep("submitting");
      setDone(await postJson<{ txHash: string; count: number }>(`/api/programs/${programId}/stages/${stage}/objections`, payload));
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setError(t(`Your proof was rejected: ${e.message} Check that the secret belongs to this program.`, `Bukti Anda ditolak: ${e.message} Pastikan rahasia ini milik program ini.`));
      else setError(e instanceof ObjectionInputError ? e.message : friendlyError(e));
    } finally {
      setStep("idle");
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border p-3 text-sm">
        <p className="font-medium">{t("Objection verified on Stellar.", "Keberatan terverifikasi di Stellar.")}</p>
        <p>
          {t(
            `Nobody, including us, can tell which donor sent it. It is objection number ${done.count} for this stage.`,
            `Tidak ada yang tahu, termasuk kami, donatur mana yang mengirimnya. Ini keberatan ke-${done.count} untuk tahap ini.`,
          )}{" "}
          {proofMs !== null && (
            <span data-testid="proof-time">
              {t(`Proof built in your browser in ${(proofMs / 1000).toFixed(1)} s.`, `Bukti dibuat di browser Anda dalam ${(proofMs / 1000).toFixed(1)} dtk.`)}{" "}
            </span>
          )}
          <a className="underline" href={expert.tx(done.txHash)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <Button
        variant="outline"
        onClick={() => {
          setSaved(notesForProgram(programId).map((n) => encodeNote(n.note)));
          setOpen(true);
        }}
      >
        {t("Object anonymously", "Ajukan keberatan anonim")}
      </Button>
    );
  }

  const busy = step !== "idle";
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">{t("Object to this stage anonymously", "Ajukan keberatan anonim untuk tahap ini")}</p>
      <p className="text-sm text-muted-foreground">
        {t(
          "Your browser proves you are one of the donors without revealing which one. Each donation can object once per stage. Your secret never leaves this device.",
          "Browser Anda membuktikan bahwa Anda salah satu donatur tanpa membuka yang mana. Tiap donasi bisa mengajukan keberatan sekali per tahap. Rahasia Anda tidak pernah keluar dari perangkat ini.",
        )}
      </p>
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {saved.map((s, i) => (
            <Button key={s} variant="secondary" size="sm" onClick={() => setSecret(s)} disabled={busy}>
              {t(`Use saved donation ${i + 1}`, `Pakai donasi tersimpan ${i + 1}`)}
            </Button>
          ))}
        </div>
      )}
      <textarea
        className="rounded-lg border bg-background px-3 py-2 font-mono text-base sm:text-xs"
        rows={3}
        placeholder={t("Paste your secret: ijsecret-…", "Tempel rahasia Anda: ijsecret-…")}
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        disabled={busy}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {proofMs !== null && step !== "proving" && !done && (
        <p className="text-sm text-muted-foreground" data-testid="proof-time">
          {t(`Proof built in your browser in ${(proofMs / 1000).toFixed(1)} s.`, `Bukti dibuat di browser Anda dalam ${(proofMs / 1000).toFixed(1)} dtk.`)}
        </p>
      )}
      {/* Confirm screen once a key is in: what is about to be sent, and what stays private. */}
      {secret.trim() && (
        <>
          <ReviewBox
            title={t("Review your objection", "Periksa keberatan Anda")}
            rows={[
              [t("Stage", "Tahap"), String(stage + 1)],
              [t("Who can see it was you", "Siapa yang tahu itu Anda"), t("Nobody, including us", "Tidak ada, termasuk kami")],
              [t("What it does", "Dampaknya"), t("Counts toward holding the stage", "Dihitung untuk menahan tahap")],
            ]}
          />
          <ImportantBox
            title={t("Important", "Penting")}
            items={[
              t("Each donation can object once per stage; a second try is refused.", "Tiap donasi bisa berkeberatan sekali per tahap; percobaan kedua ditolak."),
              t("The proof is built on this device. Your key never leaves it.", "Bukti dibuat di perangkat ini. Kunci Anda tidak pernah keluar."),
              t(
                "The objection itself is public on Stellar. A third of donors objecting holds the stage.",
                "Keberatannya sendiri publik di Stellar. Keberatan dari sepertiga donatur menahan tahap.",
              ),
            ]}
          />
        </>
      )}
      <Button size="lg" onClick={object} disabled={busy || !secret.trim()}>
        {busy && <LogoLoader inline size={16} />}
        {t(...STEP_LABEL[step])}
      </Button>
    </div>
  );
}
