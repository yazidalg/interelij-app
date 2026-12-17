"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, Ring, type IconName } from "@/components/proto/icon";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { useDonorProfile } from "@/lib/donor-profile";
import { LangSwitch, useLang } from "@/lib/i18n";

// The one top bar of the app, the same on every page: start page, donor app, house and program pages, public
// dashboard, lookup, login, new program and the steward board. Tabs on wide screens; on phones the donor tabs move
// to a bottom bar (the board keeps its own bottom bar of board sections, so it passes bottom={false}).

const TABS: [string, IconName, string, string][] = [
  ["/give", "donations", "Give", "Donasi"],
  ["/give/explore", "search", "Explore", "Jelajah"],
  ["/give/mine", "approvals", "My donations", "Donasiku"],
  ["/give/news", "activity", "News", "Kabar"],
  ["/dashboard", "overview", "Dashboard", "Dasbor"],
  ["/board", "board", "Board", "Pengurus"],
];
// Phones: five slots at most, so the bottom bar keeps the donor tabs and the profile.
const BOTTOM = [...TABS.slice(0, 4), ["/give/profile", "user", "Profile", "Profil"] as (typeof TABS)[number]];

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
  const steward = useStewardWallet();
  return (
    <div className={`ij-proto global-nav ${className}`} lang={lang}>
      <header className="dtop">
        <div className="dtop-in">
          <Link className="brand" href="/">
            <Ring />
            intereliJ
          </Link>
          <nav className="dtabs" aria-label={t("Main", "Utama")}>
            {TABS.map(([href, , en, id]) => (
              <Link key={href} href={href} className={isOn(path, href) ? "is-on" : ""} aria-current={isOn(path, href) ? "page" : undefined}>
                {t(en, id)}
              </Link>
            ))}
          </nav>
          <div className="top-actions">
            <LangSwitch t={t} lang={lang} />
            {steward.address ? (
              <Link className="me-chip me-steward" href="/board" title={steward.address} aria-label={t("Steward board", "Papan pengurus")}>
                <Icon name="board" />
                {/* The whole address, cut with "…" by CSS to fit: GAMPQ7XK… */}
                <span className="mono me-addr">{steward.address}</span>
              </Link>
            ) : (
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
            )}
          </div>
        </div>
      </header>
      {bottom && (
        <nav className="bnav" aria-label={t("Main", "Utama")}>
          {BOTTOM.map(([href, icon, en, id]) => (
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
