"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { formatFiat, type Currency } from "@/lib/asean";
import { currencyWord, formatUsdc, type PayoutRecord } from "@/lib/program";

const TERMINAL = ["completed", "success", "failed", "refunded", "expired", "cancelled"];

/** Currencies Gaian pays out in (QRIS, VietQR); see GAIAN_COUNTRIES in lib/server/gaian.ts. */
const GAIAN_CURRENCIES = ["IDR", "VND"];

/** Local currency payout for a released stage. Polls the order (no webhooks) until it reaches a final status. */
export function PayoutPanel({ programId, index, payout }: { programId: string; index: number; payout: PayoutRecord }) {
  const router = useRouter();
  const { t } = useLang();
  const done = TERMINAL.includes(payout.status);
  const currency = (payout.fiatCurrency || "IDR") as Currency;
  const money = (n: number) => formatFiat(n, currency);
  const word = currencyWord(currency);

  useEffect(() => {
    if (done) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/programs/${programId}/stages/${index}/payout`, { method: "POST" });
      if (res.ok) router.refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [done, programId, index, router]);

  return (
    <div className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
        <span className="whitespace-nowrap">{currency === "IDR" ? t("Rupiah payout", "Pembayaran rupiah") : t(`${word} payout`, `Pembayaran ${word}`)}</span>
        {payout.mock && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            {t(`Demo: ${word} payout simulated`, `Demo: pembayaran ${word} disimulasikan`)}
          </span>
        )}
      </p>
      <p>
        {t(
          `${money(payout.fiatAmount)} for ${formatUsdc(payout.settlementUsdc)} at ${money(payout.exchangeRate)} per USDC.`,
          `${money(payout.fiatAmount)} untuk ${formatUsdc(payout.settlementUsdc)} dengan kurs ${money(payout.exchangeRate)} per USDC.`,
        )}{" "}
        Status: <span className="font-medium">{payout.status}</span>
        {!done && "…"}
      </p>
      {/* What verifiers and judges check; folded so donors see the amount, not the plumbing. */}
      <details>
        <summary className="cursor-pointer text-muted-foreground">{t("Technical details", "Detail teknis")}</summary>
        <div className="mt-1 flex flex-col gap-1">
          {payout.mock && (
            <p className="text-muted-foreground">
              {GAIAN_CURRENCIES.includes(currency)
                ? t("MOCK: Gaian sandbox unavailable.", "MOCK: sandbox Gaian tidak tersedia.")
                : t(`MOCK: Gaian does not pay out in ${word}.`, `MOCK: Gaian belum membayar dalam ${word}.`)}
            </p>
          )}
          <p>
            {payout.oracle ? (
              <>
                USDC/USD oracle: {payout.oracle.usdcUsd.toFixed(4)}{" "}
                <a className="underline" href={expert.contract(payout.oracle.contractId)} target="_blank" rel="noreferrer">
                  (Reflector
                </a>
                , {new Date(payout.oracle.timestamp).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })})
                {payout.oracle.stale && <span className="text-destructive"> {t("stale reading", "data kedaluwarsa")}</span>}
              </>
            ) : (
              t("USDC/USD oracle: unavailable at payout time", "Oracle USDC/USD: tidak tersedia saat pembayaran")
            )}
          </p>
          <p className="text-muted-foreground">
            {t(
              `Reflector has no ${word} feed on testnet, so the ${word} rate above is the payout provider's quote, not an oracle rate.`,
              `Reflector belum punya feed ${word} di testnet, jadi kurs ${word} di atas adalah kutipan penyedia pembayaran, bukan kurs oracle.`,
            )}
          </p>
          {payout.depositTxHash && (
            <p>
              <a className="underline" href={expert.tx(payout.depositTxHash)} target="_blank" rel="noreferrer">
                {t("USDC sent from the payout account", "USDC dikirim dari rekening pembayaran")}
              </a>
              {payout.mock && t(` (real testnet transfer; the ${word} settlement is simulated)`, ` (transfer testnet nyata; penyelesaian ${word} disimulasikan)`)}
            </p>
          )}
          <p className="text-muted-foreground">
            {t(`Order ${payout.orderId}. Paid to the sandbox test QR, not a real vendor.`, `Order ${payout.orderId}. Dibayar ke QR uji sandbox, bukan toko sungguhan.`)}
          </p>
        </div>
      </details>
    </div>
  );
}

export function RetryRelease({ programId, index }: { programId: string; index: number }) {
  const router = useRouter();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>{t("Approved on Stellar. The release to the payout account has not finished.", "Disetujui di Stellar. Pencairan ke rekening pembayaran belum selesai.")}</p>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await postJson(`/api/programs/${programId}/stages/${index}/release`);
          } catch (e) {
            setError(friendlyError(e));
          }
          setBusy(false);
          router.refresh();
        }}
      >
        {busy ? t("Releasing on Stellar and paying out…", "Mencairkan di Stellar dan membayar…") : t("Retry release", "Ulangi pencairan")}
      </Button>
      {error && <p className="text-destructive">{error}</p>}
    </div>
  );
}
