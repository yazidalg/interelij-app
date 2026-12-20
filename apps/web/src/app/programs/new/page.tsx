"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { ImportantBox, ReviewBox, Stepper } from "@/components/proto/review-box";
import { flash } from "@/components/proto/flash-toast";
import { StewardOnboarding } from "@/components/steward-onboarding";
import { Button } from "@/components/ui/button";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { useTownSuggestions } from "@/app/give/_components/town-search";
import { COUNTRIES, countryOf, fiatToUsdc, formatFiat, type CountryCode } from "@/lib/asean";
import { placeOf, placesIn } from "@/lib/places";
import { useFiatRate } from "@/lib/use-rate";
import { shortId } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { ApiError, friendlyError, postJson } from "@/lib/errors";
import { FAITHS, MAX_RUNNING_PROGRAMS, PRESETS, WORSHIP_TYPES, formatUsdc, type CreateProgramInput, type Program } from "@/lib/program";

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
    country: "ID" as CountryCode,
    city: "",
    description: "",
    targetFiat: 0,
    stage1Title: "Stage 1",
    stage1Fiat: 0,
    stage2Title: "Stage 2",
    otherStewards: ["", ""],
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Four steps: place and target, stages, stewards, review. Every input stays mounted (hidden fieldsets), so the
  // form posts exactly what it did before; "Next" checks the current step's fields first.
  const [wizard, setWizard] = useState(0);
  const steps = useRef<(HTMLFieldSetElement | null)[]>([]);
  // One steward account serves one house of worship: if this account already does, the new program is for that
  // house, with the same faith, city and board (the server enforces it too).
  const [programs, setPrograms] = useState<Program[] | null>(null);
  // Ids of this house's running programs: at MAX_RUNNING_PROGRAMS the form gives way to a notice.
  const [running, setRunning] = useState<string[]>([]);
  useEffect(() => {
    if (!steward.address) return;
    let live = true;
    fetch(`/api/programs?steward=${encodeURIComponent(steward.address)}`)
      .then((r) => r.json())
      .then((j: { programs: Program[]; running?: string[] }) => {
        if (!live) return;
        setPrograms(j.programs);
        setRunning(j.running ?? []);
      })
      .catch(() => live && setPrograms([]));
    return () => {
      live = false;
    };
  }, [steward.address]);
  const house = programs?.find((p) => p.stewards.includes(steward.address ?? "")) ?? null;
  // A house's country is fixed with the house; its currency follows the country.
  const country = countryOf(house?.country ?? form.country)!;
  const currency = country.currency;
  const city = house?.city ?? form.city;
  const live = useFiatRate(currency);
  const { list: suggestions } = useTownSuggestions(house ? "" : city, country.code);

  // Signed out (e.g. arriving from the landing page): explain and sign in here; the form follows.
  if (!steward.address) return <StewardOnboarding />;

  if (house && running.length >= MAX_RUNNING_PROGRAMS) {
    const names = (programs ?? []).filter((p) => running.includes(p.id));
    return (
      <main className="page">
        <header className="head">
          <div>
            <p className="eyebrow">{t("New program", "Program baru")}</p>
            <h1>{t(`${MAX_RUNNING_PROGRAMS} programs are already running`, `Sudah ada ${MAX_RUNNING_PROGRAMS} program berjalan`)}</h1>
            <p className="lead">
              {t(
                `${house.name} can run up to ${MAX_RUNNING_PROGRAMS} programs at the same time. A new one can start once one of these has released all its stages.`,
                `${house.name} bisa menjalankan paling banyak ${MAX_RUNNING_PROGRAMS} program sekaligus. Program baru bisa dibuat setelah salah satu program ini mencairkan semua tahapnya.`,
              )}
            </p>
          </div>
        </header>
        <ul className="card flex flex-col gap-2">
          {names.map((p) => (
            <li key={p.id}>
              <Link className="u-link" href={`/board/programs/${p.id}`}>
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
        <p>
          <Link className="btn btn-primary" href="/board/programs">
            {t("Back to your programs", "Kembali ke program Anda")}
          </Link>
        </p>
      </main>
    );
  }

  // In cents, so ringgit or baht with sen/satang split exactly.
  const stage2Fiat = Math.max(Math.round(form.targetFiat * 100) - Math.round(form.stage1Fiat * 100), 0) / 100;
  const rate = live?.perUsdc ?? country.indicativePerUsdc;
  const liveRate = !!live && live.source !== "indicative";
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const worshipType = house?.worshipType ?? form.worshipType;
  // Rupiah keeps its words (and the labels the e2e specs use); other currencies are named by code.
  const idr = currency === "IDR";
  const amountLabel = idr ? "Rupiah" : currency;
  const step = country.fiatDecimals === 2 ? 0.01 : 1;
  const places = city.trim().length >= 2 && suggestions.length ? suggestions : placesIn(country.code);
  const otherStewards = house ? house.stewards.filter((s) => s !== steward.address) : form.otherStewards;

  // The form is noValidate (native checks would also block on the hidden steps), so each step is checked here.
  const fieldsOf = (i: number) =>
    steps.current[i]?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea") ?? [];
  const stepValid = (i: number) => [...fieldsOf(i)].every((f) => f.checkValidity());
  const next = () => {
    for (const f of fieldsOf(wizard)) if (!f.reportValidity()) return;
    setError(null);
    setWizard((w) => Math.min(w + 1, 3));
  };

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (wizard < 3) return next();
    const bad = [0, 1, 2].find((i) => !stepValid(i));
    if (bad !== undefined) return setWizard(bad);
    setSubmitting(true);
    setError(null);
    const body: CreateProgramInput = {
      name: form.name,
      worshipType,
      country: country.code,
      city,
      description: form.description,
      targetFiat: form.targetFiat,
      stages: [
        { title: form.stage1Title, amountFiat: form.stage1Fiat },
        { title: form.stage2Title, amountFiat: stage2Fiat },
      ],
      preset: "collective-2-of-3",
      stewards: [steward.address!, ...otherStewards.map((s) => s.trim())],
      creator: steward.address!,
    };
    try {
      const json = await postJson<{ program: { id: string } }>("/api/programs", body);
      flash(t(`Program created: ${form.name}. The escrow is live on Stellar.`, `Program dibuat: ${form.name}. Escrow sudah aktif di Stellar.`));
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
              `Describe the work, split the ${idr ? "rupiah target" : `target in ${currency}`} into two stages, and name your two co-stewards.`,
              `Jelaskan pekerjaannya, bagi ${idr ? "target rupiah" : `target dalam ${currency}`} menjadi dua tahap, dan isi dua pengurus lainnya.`,
            )}
          </p>
        </div>
      </header>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Stepper
          steps={[t("Place and target", "Tempat dan target"), t("Stages", "Tahap"), t("Stewards", "Pengurus"), t("Review", "Periksa")]}
          at={wizard}
        />
        <fieldset className="card" ref={(el) => void (steps.current[0] = el)} hidden={wizard !== 0}>
          <legend>{t("House of worship", "Rumah ibadah")}</legend>
          {house && (
            <p className="card-note" role="note">
              {t("Your account serves", "Akun Anda mengurus")} <b>{house.name}</b> ({FAITHS[house.worshipType].label}, {house.city}, {t(country.name.en, country.name.id)}).{" "}
              {t(
                "Each steward account serves one house of worship, so this new program is for the same house and board. To register another house of worship, use a separate account.",
                "Satu akun pengurus hanya untuk satu rumah ibadah, jadi program baru ini untuk rumah ibadah dan dewan yang sama. Untuk mendaftarkan rumah ibadah lain, gunakan akun terpisah.",
              )}{" "}
              {t(
                `Running now: ${running.length} of ${MAX_RUNNING_PROGRAMS} programs at once.`,
                `Berjalan sekarang: ${running.length} dari ${MAX_RUNNING_PROGRAMS} program sekaligus.`,
              )}
            </p>
          )}
          <label className={label}>
            {t("Name", "Nama")}
            <input className={input} required minLength={3} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Masjid Al-Ikhlas" />
          </label>
          <label className={label}>
            {t("Country", "Negara")}
            <select
              className={input}
              value={country.code}
              disabled={!!house}
              // A new country means a new currency and new towns: clear the city and the amounts.
              onChange={(e) => setForm((f) => ({ ...f, country: e.target.value as CountryCode, city: "", targetFiat: 0, stage1Fiat: 0 }))}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {t(c.name.en, c.name.id)} ({c.currency})
                </option>
              ))}
            </select>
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
                placeholder={placesIn(country.code)[0]?.name}
              />
              {/* Towns of the chosen country. The donor map places a program at its city's centre, so pick a listed town when you can. */}
              <datalist id="ij-places">
                {places.map((p) => (
                  <option key={`${p.name}|${p.province}`} value={p.name}>
                    {p.province}
                  </option>
                ))}
              </datalist>
              {city.trim().length >= 2 && !placeOf(city, country.code) && (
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
          <label className={label}>
            {idr ? t("Rupiah target", "Target rupiah") : t(`Target in ${currency}`, `Target dalam ${currency}`)}
            <input className={input} type="number" min={step} step={step} required value={form.targetFiat || ""} onChange={(e) => set("targetFiat", Number(e.target.value))} />
          </label>
          {form.targetFiat > 0 && (
            <p className="card-note" data-testid="usdc-estimate">
              {t(
                `${formatFiat(form.targetFiat, currency)} is about ${formatUsdc(fiatToUsdc(form.targetFiat, rate))} at ${liveRate ? "today's market rate" : "an indicative rate"} of ${formatFiat(rate, currency)} per USDC${live?.source === "coingecko" ? " (CoinGecko)" : live?.source === "er-api" ? " (open.er-api)" : ""}. Funds are held in USDC; ${idr ? "rupiah is" : `${currency} is`} paid out at the payout provider's rate at release time.`,
                `${formatFiat(form.targetFiat, currency)} setara sekitar ${formatUsdc(fiatToUsdc(form.targetFiat, rate))} dengan ${liveRate ? "kurs pasar hari ini" : "kurs indikatif"} ${formatFiat(rate, currency)} per USDC${live?.source === "coingecko" ? " (CoinGecko)" : live?.source === "er-api" ? " (open.er-api)" : ""}. Dana disimpan dalam USDC; ${idr ? "rupiah" : currency} dibayarkan dengan kurs penyedia pembayaran saat pencairan.`,
              )}
            </p>
          )}
        </fieldset>

        <fieldset className="card" ref={(el) => void (steps.current[1] = el)} hidden={wizard !== 1}>
          <legend>{t("Stages", "Tahap")}</legend>
          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <label className={label}>
              {t("Stage 1", "Tahap 1")}
              <input className={input} required value={form.stage1Title} onChange={(e) => set("stage1Title", e.target.value)} />
            </label>
            <label className={label}>
              {amountLabel}
              <input className={input} type="number" min={step} step={step} max={form.targetFiat - step || undefined} required value={form.stage1Fiat || ""} onChange={(e) => set("stage1Fiat", Number(e.target.value))} />
            </label>
            <label className={label}>
              {t("Stage 2", "Tahap 2")}
              <input className={input} required value={form.stage2Title} onChange={(e) => set("stage2Title", e.target.value)} />
            </label>
            <label className={label}>
              {amountLabel}
              <input className={input} readOnly value={stage2Fiat || ""} />
            </label>
          </div>
          {/* Allocation check: stage 2 takes the rest, so stage 1 must leave something for it. */}
          {form.targetFiat > 0 && (
            <p className={form.stage1Fiat > 0 && stage2Fiat > 0 ? "card-note" : "err"} role="status">
              {form.stage1Fiat > 0 && stage2Fiat > 0
                ? t(
                    `Allocated ${formatFiat(form.stage1Fiat + stage2Fiat, currency)} of ${formatFiat(form.targetFiat, currency)}: stage 1 ${Math.round((form.stage1Fiat / form.targetFiat) * 100)}%, stage 2 ${Math.round((stage2Fiat / form.targetFiat) * 100)}%.`,
                    `Teralokasi ${formatFiat(form.stage1Fiat + stage2Fiat, currency)} dari ${formatFiat(form.targetFiat, currency)}: tahap 1 ${Math.round((form.stage1Fiat / form.targetFiat) * 100)}%, tahap 2 ${Math.round((stage2Fiat / form.targetFiat) * 100)}%.`,
                  )
                : t("Stage 1 must be more than zero and less than the target, so stage 2 gets the rest.", "Tahap 1 harus lebih dari nol dan kurang dari target, agar tahap 2 mendapat sisanya.")}
            </p>
          )}
        </fieldset>

        <fieldset className="card" ref={(el) => void (steps.current[2] = el)} hidden={wizard !== 2}>
          <legend>{t("Stewards", "Pengurus")}</legend>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {t("Preset", "Preset")}
            <span className="pill pill-released">{PRESETS["collective-2-of-3"].label}</span>
          </p>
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
                pattern="G[A-Z2-7]{55}"
                title={t("A Stellar address: G followed by 55 letters and digits", "Alamat Stellar: G diikuti 55 huruf dan angka")}
                value={s}
                readOnly={!!house}
                onChange={(e) => set("otherStewards", form.otherStewards.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
        </fieldset>

        {wizard === 3 && (
          <section className="card flex flex-col gap-3">
            <ReviewBox
              title={t("Review the program", "Periksa program")}
              rows={[
                [t("Name", "Nama"), form.name],
                [t("House of worship", "Rumah ibadah"), `${FAITHS[worshipType].label}, ${city}, ${t(country.name.en, country.name.id)}`],
                [t("Target", "Target"), `${formatFiat(form.targetFiat, currency)} (≈ ${formatUsdc(fiatToUsdc(form.targetFiat, rate))})`],
                [`${t("Stage 1", "Tahap 1")}: ${form.stage1Title}`, formatFiat(form.stage1Fiat, currency)],
                [`${t("Stage 2", "Tahap 2")}: ${form.stage2Title}`, formatFiat(stage2Fiat, currency)],
                [t("Stewards", "Pengurus"), [steward.address!, ...otherStewards].map((x) => shortId(x.trim())).join(", ")],
                [t("Preset", "Preset"), PRESETS["collective-2-of-3"].label],
              ]}
            />
            <ImportantBox
              title={t("What happens on Stellar", "Yang terjadi di Stellar")}
              items={[
                t(
                  "An approver account is created whose only signers are these 3 stewards; any 2 together can approve, one alone cannot.",
                  "Akun penyetuju dibuat dengan 3 pengurus ini sebagai satu-satunya penanda tangan; 2 bersama bisa menyetujui, satu saja tidak bisa.",
                ),
                t(
                  "A Trustless Work escrow is deployed with 2 stages. Donations wait there until a stage is requested and approved.",
                  "Escrow Trustless Work dibuat dengan 2 tahap. Donasi menunggu di sana sampai tahap diajukan dan disetujui.",
                ),
                t("You sign nothing and pay no fee now; this takes up to a minute.", "Anda tidak menandatangani apa pun dan tidak membayar biaya sekarang; ini butuh hingga satu menit."),
                t("The program appears in the donor app right away.", "Program langsung tampil di aplikasi donatur."),
              ]}
            />
          </section>
        )}

        {error && (
          <p role="alert" className="err">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {wizard > 0 && (
            <Button type="button" size="lg" variant="outline" onClick={() => setWizard((w) => w - 1)} disabled={submitting}>
              {t("Back", "Kembali")}
            </Button>
          )}
          <span className="ml-auto text-sm text-muted-foreground">{t(`Step ${wizard + 1} of 4`, `Langkah ${wizard + 1} dari 4`)}</span>
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting
              ? t("Creating the steward account and escrow on Stellar…", "Membuat akun pengurus dan escrow di Stellar…")
              : wizard < 3
                ? t("Next", "Lanjut")
                : t("Create program", "Buat program")}
          </Button>
        </div>
      </form>
    </main>
  );
}
