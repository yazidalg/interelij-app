"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { publicConfig } from "@/lib/config";
import { ApiError, friendlyError, postJson } from "@/lib/errors";
import { PRESETS, WORSHIP_TYPES, formatIdr, formatUsdc, idrToUsdc, type CreateProgramInput } from "@/lib/program";

// 16px on phones: iOS zooms into smaller inputs on focus.
const input = "w-full rounded-lg border bg-background px-3 py-2 text-base sm:text-sm";
const label = "flex flex-col gap-1 text-sm font-medium";

export default function NewProgramPage() {
  const steward = useStewardWallet();
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    worshipType: "mosque" as CreateProgramInput["worshipType"],
    city: "",
    description: "",
    targetIdr: 0,
    stage1Title: "Stage 1",
    stage1Idr: 0,
    stage2Title: "Stage 2",
    otherStewards: ["", ""],
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!steward.address) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">New program</h1>
        <p className="text-muted-foreground">Only stewards can create a program. Connect Freighter first.</p>
        <Link href="/login" className="underline">
          Go to log in
        </Link>
      </main>
    );
  }

  const stage2Idr = Math.max(form.targetIdr - form.stage1Idr, 0);
  const rate = publicConfig.idrPerUsdc;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const body: CreateProgramInput = {
      name: form.name,
      worshipType: form.worshipType,
      city: form.city,
      description: form.description,
      targetIdr: form.targetIdr,
      stages: [
        { title: form.stage1Title, amountIdr: form.stage1Idr },
        { title: form.stage2Title, amountIdr: stage2Idr },
      ],
      preset: "collective-2-of-3",
      stewards: [steward.address!, ...form.otherStewards.map((s) => s.trim())],
      creator: steward.address!,
    };
    try {
      const json = await postJson<{ program: { id: string } }>("/api/programs", body);
      router.push(`/programs/${json.program.id}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Your sign-in expired. Sign in with Freighter again." : friendlyError(err));
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">New program</h1>
      <form onSubmit={submit} className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">House of worship</legend>
          <label className={label}>
            Name
            <input className={input} required minLength={3} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Masjid Al-Ikhlas" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Type
              <select className={input} value={form.worshipType} onChange={(e) => set("worshipType", e.target.value as typeof form.worshipType)}>
                {WORSHIP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              City
              <input className={input} required minLength={2} value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Bandung" />
            </label>
          </div>
          <label className={label}>
            What the funds are for
            <textarea className={input} required minLength={10} rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">Target and stages</legend>
          <label className={label}>
            Rupiah target
            <input className={input} type="number" min={1} required value={form.targetIdr || ""} onChange={(e) => set("targetIdr", Number(e.target.value))} />
          </label>
          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <label className={label}>
              Stage 1
              <input className={input} required value={form.stage1Title} onChange={(e) => set("stage1Title", e.target.value)} />
            </label>
            <label className={label}>
              Rupiah
              <input className={input} type="number" min={1} max={form.targetIdr - 1 || undefined} required value={form.stage1Idr || ""} onChange={(e) => set("stage1Idr", Number(e.target.value))} />
            </label>
            <label className={label}>
              Stage 2
              <input className={input} required value={form.stage2Title} onChange={(e) => set("stage2Title", e.target.value)} />
            </label>
            <label className={label}>
              Rupiah
              <input className={input} readOnly value={stage2Idr || ""} />
            </label>
          </div>
          {form.targetIdr > 0 && (
            <p className="text-sm text-muted-foreground">
              {formatIdr(form.targetIdr)} is about {formatUsdc(idrToUsdc(form.targetIdr, rate))} at an indicative rate of{" "}
              {formatIdr(rate)} per USDC. Funds are held in USDC; rupiah is paid out at the real rate at release time.
            </p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">Stewards</legend>
          <label className={label}>
            Preset
            <select className={input} value="collective-2-of-3" disabled>
              <option value="collective-2-of-3">{PRESETS["collective-2-of-3"].label}</option>
            </select>
          </label>
          <p className="text-sm text-muted-foreground">Each stage is released only after 2 of these 3 stewards approve.</p>
          <label className={label}>
            Steward 1 (you)
            <input className={`${input} font-mono`} readOnly value={steward.address} />
          </label>
          {form.otherStewards.map((s, i) => (
            <label key={i} className={label}>
              Steward {i + 2}
              <input
                className={`${input} font-mono`}
                required
                placeholder="G…"
                value={s}
                onChange={(e) => set("otherStewards", form.otherStewards.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
        </fieldset>

        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? "Creating the steward account and escrow on Stellar…" : "Create program"}
        </Button>
      </form>
    </main>
  );
}
