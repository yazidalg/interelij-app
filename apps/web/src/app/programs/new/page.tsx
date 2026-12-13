"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";
import { StewardOnboarding } from "@/components/steward-onboarding";
import { Button } from "@/components/ui/button";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { publicConfig } from "@/lib/config";
import { PLACES, placeOf } from "@/lib/places";
import { useIdrRate } from "@/lib/use-rate";
import { useLang } from "@/lib/i18n";
import { ApiError, friendlyError, postJson } from "@/lib/errors";
import { FAITHS, PRESETS, WORSHIP_TYPES, formatIdr, formatUsdc, idrToUsdc, type CreateProgramInput, type Program } from "@/lib/program";

// Theme classes (src/styles/ij-theme.css); inputs are 16px on phones so iOS does not zoom on focus.
const input = "input";
const label = "field";

export default function NewProgramPage() {
  const steward = useStewardWallet();
  const router = useRouter();
  const { t } = useLang();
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
  // One steward account serves one house of worship: if this account already does, the new program is for that
  // house, with the same faith, city and board (the server enforces it too).
  const [programs, setPrograms] = useState<Program[] | null>(null);
  useEffect(() => {
    if (!steward.address) return;
    let live = true;
    fetch("/api/programs")
      .then((r) => r.json())
      .then((j: { programs: Program[] }) => live && setPrograms(j.programs))
      .catch(() => live && setPrograms([]));
    return () => {
      live = false;
    };
  }, [steward.address]);
  const house = programs?.find((p) => p.stewards.includes(steward.address ?? "")) ?? null;
  const live = useIdrRate();

  // Signed out (e.g. arriving from the landing page): explain and sign in here; the form follows.
  if (!steward.address) return <StewardOnboarding />;

  const stage2Idr = Math.max(form.targetIdr - form.stage1Idr, 0);
  const rate = live?.idrPerUsdc ?? publicConfig.idrPerUsdc;
  const liveRate = !!live && live.source !== "indicative";
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const worshipType = house?.worshipType ?? form.worshipType;
  const city = house?.city ?? form.city;
  const otherStewards = house ? house.stewards.filter((s) => s !== steward.address) : form.otherStewards;

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const body: CreateProgramInput = {
      name: form.name,
      worshipType,
      city,
      description: form.description,
      targetIdr: form.targetIdr,
      stages: [
        { title: form.stage1Title, amountIdr: form.stage1Idr },
        { title: form.stage2Title, amountIdr: stage2Idr },
      ],
      preset: "collective-2-of-3",
      stewards: [steward.address!, ...otherStewards.map((s) => s.trim())],
      creator: steward.address!,
    };
    try {
      const json = await postJson<{ program: { id: string } }>("/api/programs", body);
      router.push(`/programs/${json.program.id}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t("Your sign-in expired. Sign in with Freighter again.", "Sesi masuk Anda habis. Masuk lagi dengan Freighter.") : friendlyError(err));
      setSubmitting(false);
    }
  }

  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">{t("New program · Collective trust 2 of 3", "Program baru · Amanah kolektif 2 dari 3")}</p>
          <h1>{t("Register a house of worship", "Daftarkan rumah ibadah")}</h1>
          <p className="lead">
            {t(
              "Describe the work, split the rupiah target into two stages, and name your two co-stewards.",
              "Jelaskan pekerjaannya, bagi target rupiah menjadi dua tahap, dan isi dua pengurus lainnya.",
            )}
          </p>
        </div>
      </header>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="card">
          <legend>{t("House of worship", "Rumah ibadah")}</legend>
          {house && (
            <p className="card-note" role="note">
              {t("Your account serves", "Akun Anda mengurus")} <b>{house.name}</b> ({FAITHS[house.worshipType].label}, {house.city}).{" "}
              {t(
                "Each steward account serves one house of worship, so this new program is for the same house and board. To register another house of worship, use a separate account.",
                "Satu akun pengurus hanya untuk satu rumah ibadah, jadi program baru ini untuk rumah ibadah dan dewan yang sama. Untuk mendaftarkan rumah ibadah lain, gunakan akun terpisah.",
              )}
            </p>
          )}
          <label className={label}>
            {t("Name", "Nama")}
            <input className={input} required minLength={3} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Masjid Al-Ikhlas" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              {t("Type", "Jenis")}
              <select className={input} value={worshipType} disabled={!!house} onChange={(e) => set("worshipType", e.target.value as typeof form.worshipType)}>
                {WORSHIP_TYPES.map((w) => (
                  <option key={w} value={w}>
                    {FAITHS[w].label} ({t(FAITHS[w].en, FAITHS[w].id)})
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t("City", "Kota")}
              <input
                className={input}
                required
                minLength={2}
                list="ij-places"
                value={city}
                readOnly={!!house}
                onChange={(e) => set("city", e.target.value)}
                placeholder="Kota Tarakan"
              />
              {/* The donor map places a program at its city's centre, so pick a listed town when you can. */}
              <datalist id="ij-places">
                {PLACES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.province}
                  </option>
                ))}
              </datalist>
              {city.trim().length >= 2 && !placeOf(city) && (
                <span className="card-note font-normal">
                  {t("Not in the town list yet, so this program will not show on the donor map.", "Belum ada di daftar kota, jadi program ini tidak akan tampil di peta donatur.")}
                </span>
              )}
            </label>
          </div>
          <label className={label}>
            {t("What the funds are for", "Untuk apa dananya")}
            <textarea className={input} required minLength={10} rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </label>
        </fieldset>

        <fieldset className="card">
          <legend>{t("Target and stages", "Target dan tahap")}</legend>
          <label className={label}>
            {t("Rupiah target", "Target rupiah")}
            <input className={input} type="number" min={1} required value={form.targetIdr || ""} onChange={(e) => set("targetIdr", Number(e.target.value))} />
          </label>
          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <label className={label}>
              {t("Stage 1", "Tahap 1")}
              <input className={input} required value={form.stage1Title} onChange={(e) => set("stage1Title", e.target.value)} />
            </label>
            <label className={label}>
              Rupiah
              <input className={input} type="number" min={1} max={form.targetIdr - 1 || undefined} required value={form.stage1Idr || ""} onChange={(e) => set("stage1Idr", Number(e.target.value))} />
            </label>
            <label className={label}>
              {t("Stage 2", "Tahap 2")}
              <input className={input} required value={form.stage2Title} onChange={(e) => set("stage2Title", e.target.value)} />
            </label>
            <label className={label}>
              Rupiah
              <input className={input} readOnly value={stage2Idr || ""} />
            </label>
          </div>
          {form.targetIdr > 0 && (
            <p className="card-note">
              {t(
                `${formatIdr(form.targetIdr)} is about ${formatUsdc(idrToUsdc(form.targetIdr, rate))} at ${liveRate ? "today's market rate" : "an indicative rate"} of ${formatIdr(Math.round(rate))} per USDC${live?.source === "coingecko" ? " (CoinGecko)" : live?.source === "er-api" ? " (open.er-api)" : ""}. Funds are held in USDC; rupiah is paid out at the payout provider's rate at release time.`,
                `${formatIdr(form.targetIdr)} setara sekitar ${formatUsdc(idrToUsdc(form.targetIdr, rate))} dengan ${liveRate ? "kurs pasar hari ini" : "kurs indikatif"} ${formatIdr(Math.round(rate))} per USDC${live?.source === "coingecko" ? " (CoinGecko)" : live?.source === "er-api" ? " (open.er-api)" : ""}. Dana disimpan dalam USDC; rupiah dibayarkan dengan kurs penyedia pembayaran saat pencairan.`,
              )}
            </p>
          )}
        </fieldset>

        <fieldset className="card">
          <legend>{t("Stewards", "Pengurus")}</legend>
          <label className={label}>
            Preset
            <select className={input} value="collective-2-of-3" disabled>
              <option value="collective-2-of-3">{PRESETS["collective-2-of-3"].label}</option>
            </select>
          </label>
          <p className="card-note">{t("Each stage is released only after 2 of these 3 stewards approve.", "Tiap tahap baru cair setelah 2 dari 3 pengurus ini menyetujui.")}</p>
          <label className={label}>
            {t("Steward 1 (you)", "Pengurus 1 (Anda)")}
            <input className={`${input} mono`} readOnly value={steward.address} />
          </label>
          {otherStewards.map((s, i) => (
            <label key={i} className={label}>
              {t(`Steward ${i + 2}`, `Pengurus ${i + 2}`)}
              <input
                className={`${input} mono`}
                required
                placeholder="G…"
                value={s}
                readOnly={!!house}
                onChange={(e) => set("otherStewards", form.otherStewards.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
        </fieldset>

        {error && (
          <p role="alert" className="err">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? t("Creating the steward account and escrow on Stellar…", "Membuat akun pengurus dan escrow di Stellar…") : t("Create program", "Buat program")}
        </Button>
      </form>
    </main>
  );
}
