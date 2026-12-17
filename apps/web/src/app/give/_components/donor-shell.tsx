"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, Ring, type IconName } from "@/components/proto/icon";
import { FlashToast } from "@/components/proto/flash-toast";
import { useDonorProfile } from "@/lib/donor-profile";
import { LangSwitch, useLang } from "@/lib/i18n";

// Donor app shell from the prototype (dashboard/app.js): tabs in the header on wide screens, a bottom bar on phones.

const TABS: [string, IconName, string, string][] = [
  ["/give", "overview", "Home", "Beranda"],
  ["/give/explore", "search", "Explore", "Jelajah"],
  ["/give/mine", "donations", "My donations", "Donasiku"],
  ["/give/news", "activity", "News", "Kabar"],
];
// On phones the profile chip leaves the header and joins the bottom bar.
const PROFILE: (typeof TABS)[number] = ["/give/profile", "user", "Profile", "Profil"];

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
  const top = useRef<HTMLElement>(null);
  // The home header floats over the hero and turns solid once the page scrolls (prototype: .dtop-over.is-scrolled).
  useEffect(() => {
    const el = top.current;
    if (!el || !home) return;
    const on = () => el.classList.toggle("is-scrolled", window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [home]);
  return (
    <div className="ij-proto donor" lang={lang}>
      <header ref={top} className={`dtop${home ? " dtop-over" : ""}`}>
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
          </div>
        </div>
      </header>
      <main className={`dmain${home ? " dmain-home" : ""}`} id="main">
        {children}
        <FlashToast />
      </main>
      <footer className="dfoot">
        {t(
          "intereliJ runs on Stellar's test network: test money, real escrows and real proofs. Local currency payouts are simulated in this demo.",
          "intereliJ berjalan di jaringan uji Stellar: uang uji, escrow dan bukti yang nyata. Pembayaran mata uang lokal disimulasikan di demo ini.",
        )}{" "}
        <Link href="/">{t("Start page", "Halaman awal")}</Link> · <Link href="/dashboard">{t("Public dashboard", "Dasbor publik")}</Link>
      </footer>
      <nav className="bnav" aria-label={t("Main", "Utama")}>
        {[...TABS, PROFILE].map(([href, icon, en, id]) => (
          <Link key={href} href={href} className={path === href ? "is-on" : ""} aria-current={path === href ? "page" : undefined}>
            <Icon name={icon} />
            <span>{t(en, id)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
