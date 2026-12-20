"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { COUNTRIES, countryOf, formatFiat, type Country, type CountryCode } from "@/lib/asean";
import { expert } from "@/lib/config";
import { useDonorProfile } from "@/lib/donor-profile";
import { useLang } from "@/lib/i18n";
import { DIASPORA } from "@/lib/places";
import { formatUsdc } from "@/lib/program";
import { rateSource, useFiatRate } from "@/lib/use-rate";
import type { OnRampLimits, OnRampOrder, OnRampQuote } from "@/lib/server/onramp";
import { LogoLoader } from "@/components/ui/logo-loader";

// "Pay with local currency": a labelled mock on-ramp (POST /api/onramp/quote, then /api/onramp/orders). The local
// payment is simulated; the USDC that arrives is real testnet USDC from the demo faucet. See src/lib/server/onramp.ts.

type Failure = { error: string; code?: string; limits?: OnRampLimits };
type Phase = { kind: "idle" } | { kind: "paying" } | { kind: "done"; order: OnRampOrder } | { kind: "failed"; failure: Failure };

/** The donor profile's "living in" town, if it is in an ASEAN country; else Indonesia. */
function defaultCountry(livingIn: string): CountryCode {
  const name = DIASPORA.find((d) => d.name === livingIn)?.country;
  return COUNTRIES.find((c) => c.name.en === name)?.code ?? "ID";
}

/** About 5 USDC in this currency, as a round number to start from. */
function suggested(c: Country, perUsdc: number): number {
  const x = 5 * perUsdc;
  const step = 10 ** (Math.floor(Math.log10(x)) - 1);
  const f = 10 ** c.fiatDecimals;
  return Math.round(Math.round(x / step) * step * f) / f;
}

async function post<T>(url: string, body: unknown): Promise<T | Failure> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    return res.ok ? (json as T) : ({ error: json.error ?? `HTTP ${res.status}`, code: json.code, limits: json.limits } as Failure);
  } catch {
    return { error: "Network error" };
  }
}

export function LocalTopup(props: { address: string; onFunded?: () => void }) {
  const { address, onFunded } = props;
  const { t } = useLang();
  const profile = useDonorProfile();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<CountryCode | null>(null);
  const country = countryOf(picked ?? defaultCountry(profile.livingIn))!;
  const rate = useFiatRate(country.currency);
  /** null: the donor has not typed, so the suggested amount applies. */
  const [typed, setTyped] = useState<string | null>(null);
  const amountText = typed ?? (rate ? String(suggested(country, rate.perUsdc)) : "");
  const amount = Number(amountText);
  const [quote, setQuote] = useState<{ key: string; result: OnRampQuote | Failure } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  const key = `${country.code}|${amount}|${address}|${refresh}`;
  const wantQuote = open && amount > 0 && phase.kind !== "paying";
  useEffect(() => {
    if (!wantQuote) return;
    let live = true;
    const id = setTimeout(async () => {
      const r = await post<{ quote: OnRampQuote }>("/api/onramp/quote", { country: country.code, fiatAmount: amount, destination: address });
      if (live) setQuote({ key, result: "quote" in r ? r.quote : r });
    }, 350);
    // Quotes hold for 2 minutes; ask again before that.
    const again = setInterval(() => setRefresh((n) => n + 1), 90_000);
    return () => {
      live = false;
      clearTimeout(id);
      clearInterval(again);
    };
  }, [wantQuote, key, country.code, amount, address]);

  const current = quote?.key === key ? quote.result : null;
  const q = current && "id" in current ? current : null;
  const quoteFailure = current && !("id" in current) ? current : null;

  const explain = (f: Failure): string => {
    const lim = f.limits;
    switch (f.code) {
      case "below_min":
      case "above_max":
        return lim
          ? t(
              `Choose between ${formatFiat(lim.minFiat, country.currency)} and ${formatFiat(lim.maxFiat, country.currency)} (${lim.minUsdc} to ${lim.maxUsdc} test USDC per top-up).`,
              `Pilih antara ${formatFiat(lim.minFiat, country.currency)} dan ${formatFiat(lim.maxFiat, country.currency)} (${lim.minUsdc} sampai ${lim.maxUsdc} USDC uji per isi ulang).`,
            )
          : f.error;
      case "no_trustline":
        return t(
          "This Stellar account has no USDC trustline yet. Add USDC (Circle testnet) in your wallet, then try again.",
          "Akun Stellar ini belum punya trustline USDC. Tambahkan USDC (Circle testnet) di dompet Anda, lalu coba lagi.",
        );
      case "no_account":
        return t(
          "This Stellar account does not exist on testnet yet. Fund it with Friendbot first.",
          "Akun Stellar ini belum ada di testnet. Isi dulu lewat Friendbot.",
        );
      case "faucet_empty":
        return t("The test USDC pool is empty right now. Please try again later.", "Persediaan USDC uji sedang habis. Coba lagi nanti.");
      case "rate_limited":
        return t("This wallet was topped up recently. Try again in a few minutes.", "Dompet ini baru saja diisi. Coba lagi beberapa menit lagi.");
      case "quote_expired":
        return t("The quote expired. A new one is shown; press Pay again.", "Penawaran kurs kedaluwarsa. Penawaran baru sudah tampil; tekan Bayar lagi.");
      case "not_configured":
        return t("Paying with local currency is not available on this server yet.", "Bayar dengan mata uang lokal belum tersedia di server ini.");
      default:
        return f.error === "Network error" ? t("Network error. Please try again.", "Gangguan jaringan. Coba lagi.") : f.error;
    }
  };

  async function pay() {
    if (!q) return;
    setPhase({ kind: "paying" });
    const r = await post<{ order: OnRampOrder }>("/api/onramp/orders", { quoteId: q.id });
    if ("order" in r) {
      setPhase({ kind: "done", order: r.order });
      setTyped(null);
      onFunded?.();
    } else {
      setPhase({ kind: "failed", failure: r });
      if (r.code === "quote_expired") setRefresh((n) => n + 1);
    }
  }

  const busy = phase.kind === "paying";
  const notice = t("Simulated on testnet. No real money moves.", "Simulasi di testnet. Tidak ada uang sungguhan yang berpindah.");

  return (
    <div className="flex flex-col gap-3 border-t pt-3" data-testid="local-topup">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" aria-expanded={open} data-testid="topup-open" onClick={() => setOpen(!open)}>
          {t("Pay with local currency", "Bayar dengan mata uang lokal")}
        </Button>
        <span className="text-xs text-muted-foreground" data-testid="topup-mock-note">
          {notice}
        </span>
      </div>
      {open && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="field sm:flex-1">
              {t("Country", "Negara")}
              <select
                className="input"
                data-testid="topup-country"
                value={country.code}
                disabled={busy}
                onChange={(e) => {
                  setPicked(e.target.value as CountryCode);
                  setTyped(null);
                  setPhase({ kind: "idle" });
                }}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {t(c.name.en, c.name.id)} ({c.currency})
                  </option>
                ))}
              </select>
            </label>
            <label className="field sm:flex-1">
              {t(`Amount (${country.currency})`, `Jumlah (${country.currency})`)}
              <input
                className="input"
                data-testid="topup-amount"
                type="number"
                inputMode={country.fiatDecimals ? "decimal" : "numeric"}
                min={0}
                step={country.fiatDecimals ? 0.01 : 1}
                value={amountText}
                disabled={busy}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (phase.kind !== "paying") setPhase({ kind: "idle" });
                }}
              />
            </label>
          </div>
          <p className="text-sm text-muted-foreground" data-testid="topup-quote" aria-live="polite">
            {q ? (
              <>
                {formatFiat(q.fiatAmount, q.currency)} ≈ <strong className="text-foreground">{formatUsdc(q.usdcAmount)}</strong> · 1 USDC ≈{" "}
                {formatFiat(q.rate, q.currency)} ({rateSource({ source: q.rateSource }, t)}) ·{" "}
                {t(`fee ${q.feeBps / 100}% (${formatUsdc(q.feeUsdc)})`, `biaya ${q.feeBps / 100}% (${formatUsdc(q.feeUsdc)})`)}
              </>
            ) : quoteFailure ? (
              <span className="text-destructive">{explain(quoteFailure)}</span>
            ) : amount > 0 ? (
              t("Getting a quote…", "Mengambil penawaran kurs…")
            ) : (
              t("Enter an amount.", "Masukkan jumlah.")
            )}
          </p>
          <Button className="self-start" data-testid="topup-pay" onClick={pay} disabled={!q || busy}>
            {busy && <LogoLoader inline size={16} />}
            {busy
              ? t("Confirming payment and sending USDC…", "Mengonfirmasi pembayaran dan mengirim USDC…")
              : q
                ? t(`Pay ${formatFiat(q.fiatAmount, q.currency)} (simulated)`, `Bayar ${formatFiat(q.fiatAmount, q.currency)} (simulasi)`)
                : t("Pay (simulated)", "Bayar (simulasi)")}
          </Button>
          {phase.kind !== "idle" && (
            <p
              className={`text-sm ${phase.kind === "failed" ? "text-destructive" : "text-muted-foreground"}`}
              role={phase.kind === "failed" ? "alert" : "status"}
              data-testid="topup-status"
              data-status={phase.kind === "done" ? phase.order.status : phase.kind}
            >
              {phase.kind === "paying" &&
                t(
                  "Simulated payment confirmed. Sending test USDC on Stellar…",
                  "Pembayaran simulasi terkonfirmasi. Mengirim USDC uji di Stellar…",
                )}
              {phase.kind === "done" && (
                <>
                  {t(
                    `${formatUsdc(phase.order.usdcAmount)} arrived for a simulated ${formatFiat(phase.order.fiatAmount, phase.order.currency)} payment.`,
                    `${formatUsdc(phase.order.usdcAmount)} masuk untuk pembayaran simulasi ${formatFiat(phase.order.fiatAmount, phase.order.currency)}.`,
                  )}{" "}
                  {phase.order.txHash && (
                    <a className="underline" href={expert.tx(phase.order.txHash)} target="_blank" rel="noreferrer">
                      {t("View transaction", "Lihat transaksi")}
                    </a>
                  )}
                </>
              )}
              {phase.kind === "failed" && explain(phase.failure)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
