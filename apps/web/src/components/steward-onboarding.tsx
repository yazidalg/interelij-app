"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { WalletConnectStatus } from "@/components/wallet/walletconnect-notice";
import { useLang } from "@/lib/i18n";
import { InfoTip } from "@/components/proto/info-tip";
import { LogoLoader } from "@/components/ui/logo-loader";

export const FREIGHTER_URL = "https://www.freighter.app";

/**
 * First stop for someone arriving from the landing page's "Register a house of worship": explains what
 * registering means and signs the steward in right here, so the form appears without leaving the page.
 */
export function StewardOnboarding() {
  const steward = useStewardWallet();
  const { t } = useLang();
  const missingFreighter = /not installed/i.test(steward.error ?? "");

  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">{t("New program · Stellar testnet", "Program baru · Stellar testnet")}</p>
          <h1>{t("Register a house of worship", "Daftarkan rumah ibadah")}</h1>
          <p className="lead">
          {t("Donations wait in escrow until 2 of 3 stewards approve.", "Donasi menunggu di escrow sampai 2 dari 3 pengurus menyetujui.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
              "Create a program for your mosque, church, pura, vihara, klenteng or synagogue. Donations wait in an escrow on Stellar and each stage is released only after 2 of your 3 stewards approve. This demo runs on Stellar testnet with test money.",
              "Buat program untuk masjid, gereja, pura, vihara, klenteng atau sinagoga Anda. Donasi menunggu di escrow di Stellar dan tiap tahap baru cair setelah 2 dari 3 pengurus menyetujui. Demo ini berjalan di Stellar testnet dengan uang uji.",
            )}</InfoTip>
        </p>
        </div>
      </header>

      <section className="card">
        <h2>{t("Before you start", "Sebelum mulai")}</h2>
        <ol className="steps">
          <li>
            {t("Install the", "Pasang")}{" "}
            <a className="underline" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
              {t("Freighter wallet", "dompet Freighter")}
            </a>{" "}
            {t(
              "(browser extension on a computer, or the app on a phone) and create an account. Stewards sign with it.",
              "(ekstensi browser di komputer, atau aplikasi di HP) lalu buat akun. Pengurus menandatangani dengannya.",
            )}
          </li>
          <li>{t("In Freighter, switch the network to Testnet.", "Di Freighter, ganti jaringan ke Testnet.")}</li>
          <li>{t("Have the Stellar addresses (G…) of your two co-stewards ready.", "Siapkan alamat Stellar (G…) dua pengurus lainnya.")}</li>
          <li>
            {t(
              "One steward account serves one house of worship. Use a separate account for each house.",
              "Satu akun pengurus hanya untuk satu rumah ibadah. Gunakan akun terpisah untuk tiap rumah ibadah.",
            )}
          </li>
          <li>{t("Sign in below. The program form opens right after.", "Masuk di bawah. Form program langsung terbuka setelahnya.")}</li>
        </ol>
        <WalletConnectStatus />
        <Button size="lg" onClick={steward.connect} disabled={steward.connecting}>
          {steward.connecting && <LogoLoader inline size={16} />}
          {steward.connecting ? t("Check Freighter to sign in…", "Cek Freighter untuk masuk…") : t("Sign in with Freighter", "Masuk dengan Freighter")}
        </Button>
        {steward.error && (
          <p role="alert" className="err">
            {steward.error}{" "}
            {missingFreighter && (
              <a className="underline" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
                {t("Get Freighter", "Pasang Freighter")}
              </a>
            )}
          </p>
        )}
      </section>

      <p className="card-note">
        {t("Just looking around?", "Hanya melihat-lihat?")}{" "}
        <Link className="underline" href="/dashboard">
          {t("Browse programs", "Lihat program")}
        </Link>{" "}
        {t("to see escrow balances, stages and objections live, or", "untuk melihat saldo escrow, tahap dan keberatan secara langsung, atau")}{" "}
        <Link className="underline" href="/lookup">
          {t("look up a donation", "cek donasi")}
        </Link>
        .
      </p>
    </main>
  );
}
