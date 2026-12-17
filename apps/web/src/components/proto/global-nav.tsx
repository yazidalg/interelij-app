"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { AccountMenu } from "@/components/proto/account-menu";
import { Icon, Ring } from "@/components/proto/icon";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useDonorProfile } from "@/lib/donor-profile";
import { LangSwitch, useLang } from "@/lib/i18n";
import { BOTTOM_NAV, TOP_NAV, useAppRole } from "@/lib/roles";

// The one top bar of the app, the same on every page: start page, donor app, house and program pages, public
// dashboard, lookup, login, new program and the steward board. Its tabs, the phone bottom bar and the account
// control follow the role (lib/roles.ts): a visitor, a donor or a steward sees only what is theirs. The board
// keeps its own bottom bar of board sections, so it passes bottom={false}.

const isOn = (path: string, href: string) => (href === "/give" ? path === "/give" : path === href || path.startsWith(`${href}/`));

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();

/** `className` marks where it is used (e.g. "gn-site" adds room for the bottom bar on the plain pages). */
export function GlobalNav({ bottom = true, className = "" }: { bottom?: boolean; className?: string }) {
  const path = usePathname();
  const { lang, t } = useLang();
  const profile = useDonorProfile();
  const role = useAppRole();
  const donor = useDonorWallet();
  const tabs = BOTTOM_NAV[role];
  return (
    <div className={`ij-proto global-nav ${className}`} lang={lang}>
      <header className="dtop">
        <div className="dtop-in">
          <Link className="brand" href="/">
            <Ring />
            intereliJ
          </Link>
          <nav className="dtabs" aria-label={t("Main", "Utama")}>
            {TOP_NAV[role].map(([href, , en, id]) => (
              <Link key={href} href={href} className={isOn(path, href) ? "is-on" : ""} aria-current={isOn(path, href) ? "page" : undefined}>
                {t(en, id)}
              </Link>
            ))}
          </nav>
          <div className="top-actions">
            <LangSwitch t={t} lang={lang} />
            {role === "steward" || donor.contractId ? (
              <AccountMenu look="bar" />
            ) : role === "donor" ? (
              // A donor known only by receipts on this device (no wallet connected now): the profile chip.
              <Link className={`me-chip top-nav${path === "/give/profile" ? " is-on" : ""}`} href="/give/profile" aria-label={t("Profile", "Profil")}>
                {profile.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local data URL, nothing to optimise
                  <img className="me-photo" src={profile.photo} alt="" />
                ) : profile.name ? (
                  initials(profile.name)
                ) : (
                  <Icon name="user" />
                )}
              </Link>
            ) : (
              <Link className="btn btn-quiet btn-sm top-nav" href="/login">
                {t("Sign in", "Masuk")}
              </Link>
            )}
          </div>
        </div>
      </header>
      {bottom && (
        <nav className="bnav" aria-label={t("Main", "Utama")} style={{ "--bnav-n": tabs.length } as CSSProperties}>
          {tabs.map(([href, icon, en, id]) => (
            <Link key={href} href={href} className={isOn(path, href) ? "is-on" : ""} aria-current={isOn(path, href) ? "page" : undefined}>
              <Icon name={icon} />
              <span>{t(en, id)}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
