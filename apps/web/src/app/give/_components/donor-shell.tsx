"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, Ring, type IconName } from "@/components/proto/icon";
import { useDonorProfile } from "@/lib/donor-profile";
import { LangSwitch, useLang } from "@/lib/i18n";

// Donor app shell from the prototype (dashboard/app.js): tabs in the header on wide screens, a bottom bar on phones.

const TABS: [string, IconName, string, string][] = [
  ["/give", "overview", "Home", "Beranda"],
  ["/give/explore", "search", "Explore", "Jelajah"],
  ["/give/mine", "donations", "My donations", "Donasiku"],
  ["/give/news", "activity", "News", "Kabar"],
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();

export function DonorShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { lang, t } = useLang();
  const profile = useDonorProfile();
  const home = path === "/give";
  return (
    <div className="ij-proto donor" lang={lang}>
      <header className={`dtop${home ? " dtop-over" : ""}`}>
        <div className="dtop-in">
          <Link className="brand" href="/give">
            <Ring />
            intereliJ
          </Link>
          <nav className="dtabs" aria-label={t("Main", "Utama")}>
            {TABS.map(([href, , en, id]) => (
              <Link key={href} href={href} className={path === href ? "is-on" : ""} aria-current={path === href ? "page" : undefined}>
                {t(en, id)}
              </Link>
            ))}
          </nav>
          <div className="top-actions">
            <LangSwitch t={t} lang={lang} />
            <Link className={`me-chip${path === "/give/profile" ? " is-on" : ""}`} href="/give/profile" aria-label={t("Profile", "Profil")}>
              {profile.name ? initials(profile.name) : <Icon name="user" />}
            </Link>
          </div>
        </div>
      </header>
      <main className={`dmain${home ? " dmain-home" : ""}`} id="main">
        {children}
      </main>
      <footer className="dfoot">
        {t(
          "intereliJ on Stellar testnet: test USDC, real escrows and real proofs. Rupiah payouts are simulated while the payout sandbox is down.",
          "intereliJ di Stellar testnet: USDC uji, escrow dan bukti yang nyata. Pembayaran rupiah disimulasikan selama sandbox pembayaran mati.",
        )}{" "}
        <Link href="/">{t("Start page", "Halaman awal")}</Link> · <Link href="/dashboard">{t("Public dashboard", "Dasbor publik")}</Link>
      </footer>
      <nav className="bnav" aria-label={t("Main", "Utama")}>
        {TABS.map(([href, icon, en, id]) => (
          <Link key={href} href={href} className={path === href ? "is-on" : ""} aria-current={path === href ? "page" : undefined}>
            <Icon name={icon} />
            <span>{t(en, id)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
