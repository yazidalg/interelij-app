"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/proto/icon";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { expert, shortId } from "@/lib/config";
import { useLang } from "@/lib/i18n";

// The signed-in steward's account, one component in two looks: "bar" (a compact pill in the top bar) and "block"
// (avatar, name, short address with a copy button, in the board sidebar). Both open the same menu: copy the
// address, the board, Stellar Expert, sign out.

/** A 5x5 mirrored identicon from the address, in the theme's ink: the same address always draws the same mark. */
export function Identicon({ address, size = 36 }: { address: string; size?: number }) {
  let h = 2166136261;
  for (const c of address) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++) {
      if ((h >>> (y * 3 + x)) & 1) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
    }
  return (
    // Size inline: the app's icon rule sizes every svg to 18px.
    <svg className="acct-ava" width={size} height={size} style={{ width: size, height: size }} viewBox="-1 -1 7 7" aria-hidden="true">
      <rect x="-1" y="-1" width="7" height="7" rx="3.5" className="acct-ava-bg" />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" className="acct-ava-cell" />
      ))}
    </svg>
  );
}

export function AccountMenu({ look }: { look: "bar" | "block" }) {
  const steward = useStewardWallet();
  const router = useRouter();
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const address = steward.address;
  if (!address) return null;
  const copy = () =>
    navigator.clipboard.writeText(address).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => setCopied(false),
    );
  const signOut = async () => {
    setOpen(false);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    steward.disconnect();
    router.refresh();
  };
  const name = t("Steward wallet", "Dompet pengurus");

  return (
    <div className={`acct acct-${look}`} ref={box}>
      {look === "bar" ? (
        <button type="button" className="acct-pill" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={address}>
          <Identicon address={address} size={22} />
          <span className="mono">{shortId(address)}</span>
          <Icon name="chev" className="acct-chev" />
        </button>
      ) : (
        <div className="acct-card">
          <Identicon address={address} size={40} />
          <span className="acct-text">
            <span className="acct-name">{name}</span>
            <span className="acct-addr">
              <span className="mono" title={address}>
                {shortId(address)}
              </span>
              <button type="button" className="acct-copy" onClick={copy} aria-label={t("Copy address", "Salin alamat")}>
                <Icon name={copied ? "check" : "copy"} />
              </button>
            </span>
          </span>
          <button type="button" className="acct-more" aria-haspopup="menu" aria-expanded={open} aria-label={t("Account menu", "Menu akun")} onClick={() => setOpen(!open)}>
            <Icon name="chev" className="acct-chev" />
          </button>
        </div>
      )}
      {open && (
        <div className="acct-pop" role="menu">
          {look === "bar" && (
            <div className="acct-card acct-card-pop">
              <Identicon address={address} size={40} />
              <span className="acct-text">
                <span className="acct-name">{name}</span>
                <span className="acct-addr">
                  <span className="mono">{shortId(address)}</span>
                </span>
              </span>
            </div>
          )}
          <button type="button" role="menuitem" className="acct-item" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} />
            {copied ? t("Copied", "Tersalin") : t("Copy address", "Salin alamat")}
          </button>
          {look === "bar" && (
            <Link role="menuitem" className="acct-item" href="/board" onClick={() => setOpen(false)}>
              <Icon name="board" />
              {t("Steward board", "Papan pengurus")}
            </Link>
          )}
          <a role="menuitem" className="acct-item" href={expert.account(address)} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
            <Icon name="external" />
            {t("View on Stellar Expert", "Lihat di Stellar Expert")}
          </a>
          <button type="button" role="menuitem" className="acct-item" onClick={signOut}>
            <Icon name="close" />
            {t("Sign out", "Keluar")}
          </button>
        </div>
      )}
    </div>
  );
}
