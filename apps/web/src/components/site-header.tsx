"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { publicConfig, shortId } from "@/lib/config";
import { Icon, Ring, type IconName } from "@/components/proto/icon";
import { LangSwitch, useLang } from "@/lib/i18n";

// The start page, the donor app (/give, program and house pages) and the steward board (/board) have their own headers.
const OWN_SHELL = (path: string) =>
  path === "/" || path.startsWith("/give") || path.startsWith("/board") || path.startsWith("/houses/") || (path.startsWith("/programs/") && path !== "/programs/new");

export function SiteHeader() {
  const path = usePathname();
  const { lang, t } = useLang();
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const role = steward.address ? t("Steward", "Pengurus") : donor.contractId ? t("Donor", "Donatur") : null;
  const id = steward.address ?? donor.contractId;
  if (OWN_SHELL(path)) return null;
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3">
        {publicConfig.landingUrl ? (
          <a href={publicConfig.landingUrl} className="inline-flex items-center gap-2 font-semibold tracking-tight [&>svg]:size-[18px]">
            <Ring />
            intereliJ
          </a>
        ) : (
          <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight [&>svg]:size-[18px]">
            <Ring />
            intereliJ
          </Link>
        )}
        <nav className="flex min-w-0 items-center gap-3 whitespace-nowrap text-sm sm:gap-4">
          <span className="contents max-[860px]:hidden">
          <Link href="/give" className="text-muted-foreground hover:text-foreground">
            {t("Give", "Donasi")}
          </Link>
          <Link href="/board" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            {t("Board", "Pengurus")}
          </Link>
          <Link href="/dashboard" className="text-muted-foreground hover:text-foreground">
            {t("Dashboard", "Dasbor")}
          </Link>
          <Link href="/lookup" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            {t("Look up", "Cek")}
          </Link>
          <Link href="/programs/new" className="text-muted-foreground hover:text-foreground">
            <span className="sm:hidden">{t("New", "Baru")}</span>
            <span className="hidden sm:inline">{t("New program", "Program baru")}</span>
          </Link>
          <Link href="/login" className="truncate text-muted-foreground hover:text-foreground">
            {role ? (
              <>
                <span className="hidden sm:inline">{role} </span>
                <span className="font-mono">{shortId(id!)}</span>
              </>
            ) : (
              t("Log in", "Masuk")
            )}
          </Link>
          </span>
          <LangSwitch t={t} lang={lang} />
        </nav>
      </div>
      {/* Phones: the same links as a bar at the bottom of the screen. */}
      <nav className="bbar bbar-site" aria-label={t("Main", "Utama")}>
        {BAR.map(([href, icon, en, id]) => (
          <Link key={href} href={href} className={path.startsWith(href) ? "is-on" : ""} aria-current={path.startsWith(href) ? "page" : undefined}>
            <Icon name={icon} />
            <span>{href === "/login" && role ? role : t(en, id)}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}

const BAR: [string, IconName, string, string][] = [
  ["/give", "donations", "Give", "Donasi"],
  ["/board", "board", "Board", "Pengurus"],
  ["/dashboard", "overview", "Dashboard", "Dasbor"],
  ["/lookup", "search", "Look up", "Cek"],
  ["/programs/new", "plus", "New", "Baru"],
  ["/login", "user", "Log in", "Masuk"],
];
