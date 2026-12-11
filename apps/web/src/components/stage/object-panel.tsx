"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { notesForProgram } from "@/lib/notes";
import { ObjectionInputError, proveObjection, type Snarkjs } from "@/lib/objection";
import { decodeNote, encodeNote } from "@/lib/zk";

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
const STEP_LABEL: Record<Step, string> = {
  idle: "Prove and object",
  loading: "Loading the donor list…",
  proving: "Building the proof in your browser…",
  submitting: "Submitting to Stellar…",
};

export function ObjectPanel({ programId, stage }: { programId: string; stage: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ txHash: string; count: number } | null>(null);

  async function object() {
    setError(null);
    const note = decodeNote(secret);
    if (!note) return setError("That does not look like an intereliJ secret (ijsecret-…).");
    if (note.programId !== programId) return setError("This secret belongs to a different program.");
    try {
      setStep("loading");
      const [snarkjs, res] = await Promise.all([loadSnarkjs(), fetch(`/api/programs/${programId}/leaves`)]);
      const tree = await res.json();
      if (!res.ok) throw new Error(tree.error);
      setStep("proving");
      const payload = await proveObjection(snarkjs, note, tree.leaves.map(BigInt), stage);
      if (payload.root !== tree.root) throw new Error("The donor list is still syncing with Stellar. Try again in a moment.");
      setStep("submitting");
      const sub = await fetch(`/api/programs/${programId}/stages/${stage}/objections`, { method: "POST", body: JSON.stringify(payload) });
      const json = await sub.json();
      if (!sub.ok) throw new Error(json.error);
      setDone(json);
      router.refresh();
    } catch (e) {
      setError(e instanceof ObjectionInputError || e instanceof Error ? e.message : String(e));
    } finally {
      setStep("idle");
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border p-3 text-sm">
        <p className="font-medium">Objection verified on Stellar.</p>
        <p>
          Nobody, including us, can tell which donor sent it. It is objection number {done.count} for this stage.{" "}
          <a className="underline" href={expert.tx(done.txHash)} target="_blank" rel="noreferrer">
            View transaction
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
        Object anonymously
      </Button>
    );
  }

  const busy = step !== "idle";
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">Object to this stage anonymously</p>
      <p className="text-sm text-muted-foreground">
        Your browser proves you are one of the donors without revealing which one. Each donation can object once per
        stage. Your secret never leaves this device.
      </p>
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {saved.map((s, i) => (
            <Button key={s} variant="secondary" size="sm" onClick={() => setSecret(s)} disabled={busy}>
              Use saved donation {i + 1}
            </Button>
          ))}
        </div>
      )}
      <textarea
        className="rounded-lg border bg-background px-3 py-2 font-mono text-xs"
        rows={3}
        placeholder="Paste your secret: ijsecret-…"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        disabled={busy}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button onClick={object} disabled={busy || !secret.trim()}>
        {STEP_LABEL[step]}
      </Button>
    </div>
  );
}
