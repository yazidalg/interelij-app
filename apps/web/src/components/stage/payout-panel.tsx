"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { formatIdr, formatUsdc, type PayoutRecord } from "@/lib/program";

const TERMINAL = ["completed", "success", "failed", "refunded", "expired", "cancelled"];

/** Rupiah payout for a released stage. Polls the order (no webhooks) until it reaches a final status. */
export function PayoutPanel({ programId, index, payout }: { programId: string; index: number; payout: PayoutRecord }) {
  const router = useRouter();
  const { t } = useLang();
  const done = TERMINAL.includes(payout.status);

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
        <span className="whitespace-nowrap">{t("Rupiah payout", "Pembayaran rupiah")}</span>
        {payout.mock && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            {t("MOCK: Gaian sandbox unavailable", "MOCK: sandbox Gaian tidak tersedia")}
          </span>
        )}
      </p>
      <p>
        {t(
          `${formatIdr(payout.fiatAmount)} for ${formatUsdc(payout.settlementUsdc)} at ${formatIdr(Math.round(payout.exchangeRate))} per USDC.`,
          `${formatIdr(payout.fiatAmount)} untuk ${formatUsdc(payout.settlementUsdc)} dengan kurs ${formatIdr(Math.round(payout.exchangeRate))} per USDC.`,
        )}{" "}
        Status: <span className="font-medium">{payout.status}</span>
        {!done && "…"}
      </p>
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
          "Reflector has no rupiah feed on testnet, so the rupiah rate above is the payout provider's quote, not an oracle rate.",
          "Reflector belum punya feed rupiah di testnet, jadi kurs rupiah di atas adalah kutipan penyedia pembayaran, bukan kurs oracle.",
        )}
      </p>
      {payout.depositTxHash && (
        <p>
          <a className="underline" href={expert.tx(payout.depositTxHash)} target="_blank" rel="noreferrer">
            {t("USDC sent from the payout account", "USDC dikirim dari rekening pembayaran")}
          </a>
          {payout.mock && t(" (real testnet transfer; the rupiah settlement is simulated)", " (transfer testnet nyata; penyelesaian rupiah disimulasikan)")}
        </p>
      )}
      <p className="text-muted-foreground">
        {t(`Order ${payout.orderId}. Paid to the sandbox test QR, not a real vendor.`, `Order ${payout.orderId}. Dibayar ke QR uji sandbox, bukan toko sungguhan.`)}
      </p>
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
