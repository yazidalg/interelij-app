"use client";

import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { WalletConnectPopup, WalletConnectStatus } from "@/components/wallet/walletconnect-notice";
import { expert } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { InfoTip } from "@/components/proto/info-tip";
import { FREIGHTER_URL } from "@/components/steward-onboarding";

export default function LoginPage() {
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const { t } = useLang();
  const busy = donor.status !== "idle";

  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">{t("Sign in · Stellar testnet", "Masuk · Stellar testnet")}</p>
          <h1>{t("Log in", "Masuk")}</h1>
          <p className="lead">
          {t("Donors: fingerprint or face. Stewards: Freighter.", "Donatur: sidik jari atau wajah. Pengurus: Freighter.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
              "Donors use their device's fingerprint or face unlock (a passkey). Stewards sign with the Freighter wallet: the browser extension on a computer, or the Freighter app on a phone.",
              "Donatur memakai sidik jari atau buka wajah di perangkat ini (passkey). Pengurus menandatangani dengan dompet Freighter: ekstensi browser di komputer, atau aplikasi Freighter di HP.",
            )}</InfoTip>
        </p>
        </div>
      </header>

      <section className="card">
        <h2>{t("Donor: passkey", "Donatur: passkey")}</h2>
        <p className="card-note">
          {t(
            "A smart wallet secured by your device passkey. No seed phrase, and network fees are sponsored.",
            "Dompet pintar yang diamankan passkey perangkat Anda. Tanpa seed phrase, dan biaya jaringan ditanggung.",
          )}
        </p>
        {donor.contractId ? (
          <>
            <p className="text-sm">
              {t("Wallet", "Dompet")}{" "}
              <a className="mono break-all underline" href={expert.contract(donor.contractId)} target="_blank" rel="noreferrer">
                {donor.contractId}
              </a>
            </p>
            <Button size="lg" variant="outline" onClick={donor.disconnect} disabled={busy}>
              {t("Log out", "Keluar")}
            </Button>
          </>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" onClick={donor.create} disabled={busy}>
              {donor.status === "working" ? t("Waiting for passkey…", "Menunggu passkey…") : t("Create passkey wallet", "Buat dompet passkey")}
            </Button>
            <Button size="lg" variant="outline" onClick={donor.connect} disabled={busy}>
              {t("Use existing passkey", "Pakai passkey yang sudah ada")}
            </Button>
          </div>
        )}
        {donor.error && (
          <p role="alert" className="err">
            {donor.error}
          </p>
        )}
      </section>

      <section className="card">
        <h2>{t("Steward: Freighter", "Pengurus: Freighter")}</h2>
        <p className="card-note">
          {t(
            "Stewards approve stages together, 2 of 3. Approvals are signed with the Freighter wallet on Testnet.",
            "Pengurus menyetujui tahap bersama, 2 dari 3. Persetujuan ditandatangani dengan dompet Freighter di Testnet.",
          )}{" "}
          <a className="underline" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
            {t("Install Freighter", "Pasang Freighter")}
          </a>
        </p>
        <WalletConnectStatus />
        {steward.address ? (
          <>
            <p className="text-sm">
              {t("Account", "Akun")}{" "}
              <a className="mono break-all underline" href={expert.account(steward.address)} target="_blank" rel="noreferrer">
                {steward.address}
              </a>
            </p>
            <Button size="lg" variant="outline" onClick={steward.disconnect}>
              {t("Log out", "Keluar")}
            </Button>
          </>
        ) : (
          <Button size="lg" onClick={steward.connect} disabled={steward.connecting}>
            {steward.connecting
              ? t("Check Freighter (extension or phone app) to sign in…", "Cek Freighter (ekstensi atau aplikasi HP) untuk masuk…")
              : t("Sign in with Freighter", "Masuk dengan Freighter")}
          </Button>
        )}
        {steward.error && (
          <p role="alert" className="err">
            {steward.error}
          </p>
        )}
      </section>
      <WalletConnectPopup />
    </main>
  );
}
