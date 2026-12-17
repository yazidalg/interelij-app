"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/proto/icon";
import { StewardAvatar } from "@/components/proto/steward-avatar";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { useDonorProfile } from "@/lib/donor-profile";
import { expert, shortId } from "@/lib/config";
import { useLang } from "@/lib/i18n";

// The signed-in account, one component in two looks: "bar" (a compact pill in the top bar) and "block" (avatar,
// name, short address with a copy button, in the board sidebar). The menu follows the role (lib/roles.ts):
//   steward  Freighter account: copy, steward board, new program, Stellar Expert, sign out (ends the session)
//   donor    passkey wallet on this device: copy, my donations, profile, Stellar Expert, sign out (forgets the
//            wallet on this device; the passkey itself stays and "I've given before" brings it back)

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
  const donor = useDonorWallet();
  const profile = useDonorProfile();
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
  // One role at a time: a Freighter session wins over a donor wallet on the same device.
  const kind: "steward" | "donor" | null = steward.address ? "steward" : donor.contractId ? "donor" : null;
  const address = steward.address ?? donor.contractId;
  if (!kind || !address) return null;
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
    if (kind === "steward") {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      steward.disconnect();
    } else await donor.disconnect();
    router.refresh();
  };
  const name = kind === "steward" ? t("Steward wallet", "Dompet pengurus") : profile.name || t("Donor wallet", "Dompet donatur");
  const role = kind === "steward" ? t("Steward", "Pengurus") : t("Donor", "Donatur");
  const explorer = kind === "steward" ? expert.account(address) : expert.contract(address);

  return (
    <div className={`acct acct-${look}`} ref={box}>
      {look === "bar" ? (
        <button type="button" className="acct-pill" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={address}>
          {kind === "steward" ? <StewardAvatar address={address} size={22} /> : <Identicon address={address} size={22} />}
          <span className="mono">{shortId(address)}</span>
          <Icon name="chev" className="acct-chev" />
        </button>
      ) : (
        <div className="acct-card">
          {kind === "steward" ? <StewardAvatar address={address} size={40} /> : <Identicon address={address} size={40} />}
          <span className="acct-text">
            <span className="acct-name">
                  {name} <span className={`acct-role acct-role-${kind}`}>{role}</span>
                </span>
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
              {kind === "steward" ? <StewardAvatar address={address} size={40} /> : <Identicon address={address} size={40} />}
              <span className="acct-text">
                <span className="acct-name">
                  {name} <span className={`acct-role acct-role-${kind}`}>{role}</span>
                </span>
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
          {kind === "steward" ? (
            <>
              {look === "bar" && (
                <Link role="menuitem" className="acct-item" href="/board" onClick={() => setOpen(false)}>
                  <Icon name="board" />
                  {t("Steward board", "Papan pengurus")}
                </Link>
              )}
              <Link role="menuitem" className="acct-item" href="/programs/new" onClick={() => setOpen(false)}>
                <Icon name="plus" />
                {t("New program", "Program baru")}
              </Link>
            </>
          ) : (
            <>
              <Link role="menuitem" className="acct-item" href="/give/mine" onClick={() => setOpen(false)}>
                <Icon name="approvals" />
                {t("My donations", "Donasiku")}
              </Link>
              <Link role="menuitem" className="acct-item" href="/give/profile" onClick={() => setOpen(false)}>
                <Icon name="user" />
                {t("Profile", "Profil")}
              </Link>
            </>
          )}
          <a role="menuitem" className="acct-item" href={explorer} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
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
