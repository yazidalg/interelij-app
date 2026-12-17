"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { publicConfig, shortId } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { LocalTopup } from "./local-topup";

/**
 * "Other ways to add money" (folded): the full address to send to (copy or scan), which USDC counts, and the ways to
 * fund it (`children`: the test faucet; then the simulated local-currency top-up). Donors who already hold USDC in
 * another account kept funding that account instead of this one.
 */
export function FundWallet(props: {
  address: string;
  /** Called after money arrived through this box, so the panel can re-read the balance. */
  onFunded?: () => void;
  children?: ReactNode;
}) {
  const { address, onFunded, children } = props;
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const contract = address.startsWith("C");

  return (
    // Folded: first-time donors only need the test-money button; the address, QR and top-up are for everyone else.
    <details className="rounded-lg border p-4" data-testid="fund-wallet">
      <summary className="cursor-pointer font-medium">{t("Other ways to add money", "Cara lain mengisi dana")}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {t(
            "Send testnet USDC to this wallet's address from any Stellar wallet.",
            "Kirim USDC testnet ke alamat dompet ini dari dompet Stellar mana pun.",
          )}
        </p>
        <code data-testid="wallet-address" className="break-all rounded bg-background p-2 text-xs">
          {address}
        </code>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigator.clipboard.writeText(address).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? t("Copied", "Tersalin") : t("Copy address", "Salin alamat")}
          </Button>
          <Button variant="outline" size="sm" aria-expanded={showQr} onClick={() => setShowQr(!showQr)}>
            {showQr ? t("Hide QR code", "Sembunyikan kode QR") : t("Show QR code", "Tampilkan kode QR")}
          </Button>
        </div>
        {showQr && <AddressQr address={address} />}
        <p className="text-xs text-muted-foreground">
          {t("Only USDC issued by", "Hanya USDC yang diterbitkan oleh")}{" "}
          <span className="font-mono" title={publicConfig.usdcIssuer}>
            {shortId(publicConfig.usdcIssuer)}
          </span>{" "}
          {t(
            "(Circle, testnet) counts. Other tokens named USDC will not show up here.",
            "(Circle, testnet) yang dihitung. Token lain bernama USDC tidak akan muncul di sini.",
          )}
          {contract &&
            ` ${t(
              "Some wallets and exchanges cannot send to an address starting with C yet; if yours refuses, use the test USDC button.",
              "Sebagian dompet dan bursa belum bisa mengirim ke alamat yang diawali C; jika milik Anda menolak, pakai tombol USDC uji.",
            )}`}
        </p>
        {children}
        <LocalTopup address={address} onFunded={onFunded} />
      </div>
    </details>
  );
}

function AddressQr({ address }: { address: string }) {
  const { t } = useLang();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // A PNG, not inline SVG: the app's icon styles (fill and stroke on every svg) would garble the modules.
    import("qrcode")
      .then((q) => q.toDataURL(address, { margin: 1, width: 320, errorCorrectionLevel: "M" }))
      .then((s) => live && setSrc(s))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [address]);
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local data URL, nothing to optimise
    <img src={src} alt={t("QR code of the wallet address", "Kode QR alamat dompet")} data-testid="wallet-qr" className="w-44 rounded-md bg-white p-2" />
  );
}
