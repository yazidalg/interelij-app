"use client";

import { useLang } from "@/lib/i18n";

// The trust model in three plain steps, for first-time donors: shown on the start page and above the donate box.
const STEPS: [string, string, string, string][] = [
  ["Held safely", "Ditahan aman", "Your gift waits in a locked fund on Stellar, not in anyone's account.", "Donasi Anda menunggu di dana terkunci di Stellar, bukan di rekening siapa pun."],
  [
    "2 of 3 stewards sign",
    "2 dari 3 pengurus setuju",
    "Money moves one stage at a time, only with an invoice and two signatures. Donors can object anonymously.",
    "Dana cair per tahap, hanya dengan nota dan dua tanda tangan. Donatur bisa berkeberatan secara anonim.",
  ],
  ["Proof posted", "Bukti diunggah", "The paid receipt and work photos are posted after each stage.", "Kwitansi lunas dan foto pengerjaan diunggah setelah tiap tahap."],
];

/** `compact`: the three step names on one line (the start page card), without the explanations. */
export function HowProtected({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useLang();
  if (compact)
    return (
      <section className={`flex flex-col gap-2 ${className}`} aria-label={t("How your gift is protected", "Cara donasi Anda dilindungi")}>
        <p className="eyebrow">{t("How your gift is protected", "Cara donasi Anda dilindungi")}</p>
        <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {STEPS.map(([en, id], i) => (
            <li key={en} className="flex items-center gap-1.5">
              <span className="mono flex size-5 items-center justify-center rounded-full border text-xs" aria-hidden="true">
                {i + 1}
              </span>
              <b>{t(en, id)}</b>
            </li>
          ))}
        </ol>
      </section>
    );
  return (
    <section className={`flex flex-col gap-3 ${className}`} aria-label={t("How your gift is protected", "Cara donasi Anda dilindungi")}>
      <p className="eyebrow">{t("How your gift is protected", "Cara donasi Anda dilindungi")}</p>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map(([en, id, enNote, idNote], i) => (
          <li key={en} className="flex gap-3 rounded-[14px] border p-3">
            <span className="mono flex size-7 shrink-0 items-center justify-center rounded-full border text-sm" aria-hidden="true">
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="text-[15px]">{t(en, id)}</b>
              <span className="text-sm opacity-80">{t(enNote, idNote)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
