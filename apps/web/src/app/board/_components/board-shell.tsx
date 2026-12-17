"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode, type SubmitEvent } from "react";
import { Icon, Ring, type IconName } from "@/components/proto/icon";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { WalletConnectPopup, WalletConnectStatus } from "@/components/wallet/walletconnect-notice";
import { FREIGHTER_URL } from "@/components/steward-onboarding";
import { expert, shortId } from "@/lib/config";
import { LangSwitch, useLang } from "@/lib/i18n";
import { houseId } from "@/lib/house";
import { faith } from "@/lib/program";
import { normalizeReceiptCode } from "@/lib/receipt";
import { useBoard, waitingForMe } from "./board-context";

// Steward board shell from the prototype (dashboard/index.html + dash.js): sidebar, top bar, main column.

const NAV: [string, IconName, string, string][] = [
  ["/board", "overview", "Overview", "Ringkasan"],
  ["/board/programs", "programs", "Programs", "Program"],
  ["/board/approvals", "approvals", "Approvals", "Persetujuan"],
  ["/board/donations", "donations", "Donations", "Donasi"],
  ["/board/payouts", "payouts", "Payouts", "Pencairan"],
  ["/board/objections", "objections", "Objections", "Keberatan"],
  ["/board/activity", "activity", "Activity log", "Riwayat"],
  ["/board/stewards", "board", "Stewards", "Pengurus"],
  ["/board/house", "pin", "House profile", "Profil rumah ibadah"],
];

export function BoardShell({ children }: { children: ReactNode }) {
  const board = useBoard();
  const path = usePathname();
  const router = useRouter();
  const steward = useStewardWallet();
  const { lang, t } = useLang();
  const [navOpen, setNavOpen] = useState(false);
  const [pop, setPop] = useState(false);
  const { data, me } = board;
  const counts: Record<string, number> = {
    "/board/approvals": waitingForMe(board).length,
    "/board/objections": data.programs.reduce((n, p) => n + p.stages.filter((s) => s.status === "held").length, 0),
  };
  const first = data.programs[0];

  const search = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = normalizeReceiptCode(String(new FormData(e.currentTarget).get("q") ?? ""));
    if (code) router.push(`/lookup?code=${code}`);
  };

  return (
    <div className={`ij-proto${navOpen ? " nav-open" : ""}`} lang={lang}>
      <a className="skip" href="#main">
        {t("Skip to content", "Langsung ke isi")}
      </a>
      <div className="shell">
        <aside className="side" aria-label={t("Main navigation", "Navigasi utama")}>
          <div className="side-head">
            <Link className="brand" href="/board">
              <Ring />
              intereliJ
            </Link>
            <button className="icon-btn side-close" type="button" aria-label={t("Close menu", "Tutup menu")} onClick={() => setNavOpen(false)}>
              <Icon name="close" />
            </button>
          </div>
          <div className="pop-anchor">
            <button className="house" type="button" aria-haspopup="true" aria-expanded={pop} onClick={() => setPop(!pop)}>
              <span className="house-mark" aria-hidden="true">
                {first ? faith(first.worshipType).label.slice(0, 2).toUpperCase() : "IJ"}
              </span>
              <span className="house-text">
                <span className="house-name">{first ? first.name : t("No program yet", "Belum ada program")}</span>
                <span className="house-place">
                  {data.programs.length > 1
                    ? t(`${data.programs.length} programs`, `${data.programs.length} program`)
                    : first
                      ? `${faith(first.worshipType).label}, ${first.city}`
                      : t("Register your house of worship", "Daftarkan rumah ibadah Anda")}
                </span>
              </span>
              <Icon name="chev" className="chev" />
            </button>
            <div className="pop" hidden={!pop}>
              <p className="pop-label">{t("Your programs", "Program Anda")}</p>
              {data.programs.map((p) => (
                <Link key={p.id} className="pop-item" href={`/board/programs/${p.id}`} onClick={() => setPop(false)}>
                  <span className="avatar avatar-sm" aria-hidden="true">
                    {faith(p.worshipType).label.slice(0, 2).toUpperCase()}
                  </span>
                  <span>
                    <span className="pop-strong">{p.name}</span>
                    <span className="pop-meta">
                      {faith(p.worshipType).label} · {p.city}
                    </span>
                  </span>
                </Link>
              ))}
              <hr />
              <Link className="pop-item" href="/programs/new">
                <Icon name="plus" />
                {t("New program", "Program baru")}
              </Link>
              <Link className="pop-item" href="/dashboard" target="_blank">
                <Icon name="eye" />
                {t("See what donors see", "Lihat seperti donatur")}
              </Link>
            </div>
          </div>
          <nav className="nav">
            {NAV.map(([href, icon, en, id]) => {
              const on = href === "/board" ? path === "/board" : path.startsWith(href);
              return (
                <Link key={href} className={`nav-item${on ? " is-active" : ""}`} href={href} aria-current={on ? "page" : undefined} onClick={() => setNavOpen(false)}>
                  <Icon name={icon} />
                  {t(en, id)}
                  {counts[href] ? <span className="count">{counts[href]}</span> : null}
                </Link>
              );
            })}
          </nav>
          <Link className="nav-item nav-out" href={board.views[0] ? `/houses/${houseId(board.views[0].program.stewards)}` : "/dashboard"} target="_blank">
            <Icon name="external" />
            {t("Public page", "Halaman publik")}
          </Link>
          <div className="side-foot">
            <p className="testnet">
              <span className="dot" aria-hidden="true" />
              {t("Stellar testnet. No real money moves.", "Stellar testnet. Belum ada uang sungguhan yang berpindah.")}
            </p>
            <div className="me">
              <span className="avatar" aria-hidden="true">
                {me.slice(0, 2)}
              </span>
              <span className="me-text">
                <a className="me-name mono" href={expert.account(me)} target="_blank" rel="noreferrer">
                  {shortId(me)}
                </a>
                <button
                  className="link-btn me-role"
                  type="button"
                  onClick={async () => {
                    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
                    steward.disconnect();
                    router.refresh();
                  }}
                >
                  {t("Sign out", "Keluar")}
                </button>
              </span>
            </div>
          </div>
        </aside>
        <div className="scrim" onClick={() => setNavOpen(false)} />
        <div className="main-col">
          <header className="top">
            <button className="icon-btn menu-btn" type="button" aria-label={t("Open menu", "Buka menu")} onClick={() => setNavOpen(true)}>
              <Icon name="menu" />
            </button>
            <Link className="brand top-brand" href="/board" aria-label="intereliJ">
              <Ring />
              intereliJ
            </Link>
            <form className="search" role="search" onSubmit={search}>
              <Icon name="search" />
              <label className="sr" htmlFor="q">
                {t("Find a receipt code", "Cari kode kuitansi")}
              </label>
              <input id="q" name="q" type="search" placeholder={t("Find a receipt code, e.g. IJ-7K3F", "Cari kode kuitansi, mis. IJ-7K3F")} spellCheck={false} autoComplete="off" />
            </form>
            <div className="top-actions">
              <LangSwitch t={t} lang={lang} />
              {/* Phones: both live in the "More" menu opened from the bottom bar (proto-app.css). */}
              <Link className="btn btn-quiet top-nav" href="/programs/new">
                <Icon name="plus" />
                {t("New program", "Program baru")}
              </Link>
              <Link className="btn btn-primary top-nav" href="/dashboard">
                {t("Public dashboard", "Dasbor publik")}
              </Link>
            </div>
          </header>
          <main id="main" className="main has-bbar" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
      {/* Phones: the main sections at the bottom of the screen; "More" opens the full menu. */}
      <nav className="bbar" aria-label={t("Main", "Utama")}>
        {NAV.filter(([href]) => ["/board", "/board/programs", "/board/approvals", "/board/objections"].includes(href)).map(([href, icon, en, id]) => {
          const on = href === "/board" ? path === "/board" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={on ? "is-on" : ""} aria-current={on ? "page" : undefined}>
              <Icon name={icon} />
              <span>{t(en, id)}</span>
              {counts[href] ? <span className="count">{counts[href]}</span> : null}
            </Link>
          );
        })}
        <button type="button" onClick={() => setNavOpen(true)} aria-label={t("More", "Lainnya")}>
          <Icon name="menu" />
          <span>{t("More", "Lainnya")}</span>
        </button>
      </nav>
      <WalletConnectPopup />
    </div>
  );
}

/** Shown instead of the board until a steward signs in (Freighter extension or phone app). */
export function BoardGate() {
  const steward = useStewardWallet();
  const router = useRouter();
  const { lang, t } = useLang();
  // The session cookie is set by the sign-in; reload the server data once it is.
  useEffect(() => {
    if (steward.address) router.refresh();
  }, [steward.address, router]);
  return (
    <div className="ij-proto" lang={lang}>
      <header className="gate-top">
        <Link className="brand" href="/">
          <Ring />
          intereliJ
        </Link>
        <LangSwitch t={t} lang={lang} />
      </header>
      <section className="panel gate">
        <p className="eyebrow">{t("Steward board", "Papan pengurus")}</p>
        <h1>{t("Sign in to your board", "Masuk ke papan pengurus")}</h1>
        <p className="muted-p">
          {t(
            "Stewards sign with the Freighter wallet: the browser extension on a computer, or the Freighter app on a phone. Signing in proves your Stellar address; it moves no money.",
            "Pengurus menandatangani dengan dompet Freighter: ekstensi browser di komputer, atau aplikasi Freighter di HP. Masuk hanya membuktikan alamat Stellar Anda; tidak ada uang yang berpindah.",
          )}
        </p>
        <WalletConnectStatus />
        <button className="btn btn-primary" type="button" onClick={steward.connect} disabled={steward.connecting}>
          <Icon name="lock" />
          {steward.connecting ? t("Check Freighter to sign in…", "Cek Freighter untuk masuk…") : t("Sign in with Freighter", "Masuk dengan Freighter")}
        </button>
        {steward.error && (
          <p role="alert" className="form-err">
            {steward.error}
          </p>
        )}
        <p className="hint">
          {t("No Freighter yet?", "Belum punya Freighter?")}{" "}
          <a href={FREIGHTER_URL} target="_blank" rel="noreferrer">
            {t("Install it free", "Pasang gratis")}
          </a>{" "}
          {t("(browser extension or phone app), switch it to Testnet, then come back here.", "(ekstensi browser atau aplikasi HP), pindahkan ke Testnet, lalu kembali ke sini.")}
        </p>
        <p className="hint">
          {t("New house of worship?", "Rumah ibadah baru?")} <Link href="/programs/new">{t("Register it here", "Daftarkan di sini")}</Link> ·{" "}
          <Link href="/give">{t("I want to give instead", "Saya ingin berdonasi")}</Link>
        </p>
      </section>
      <WalletConnectPopup />
    </div>
  );
}
