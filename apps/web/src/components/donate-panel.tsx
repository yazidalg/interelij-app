"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useDonorStellarWallet } from "@/components/wallet/donor-stellar-wallet";
import { DEMO_FAUCET_USDC, expert, shortId } from "@/lib/config";
import { INSUFFICIENT_USDC, api, friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { formatFiat, type Currency } from "@/lib/asean";
import { rateSource, useFiatRate } from "@/lib/use-rate";
import { formatUsdc } from "@/lib/program";
import { useDonorProfile } from "@/lib/donor-profile";
import { DONOR_COUNTRIES, donorCountryOf } from "@/lib/places";
import { donateWith, type DonationReceipt, type SendUsdc } from "./donate/donate-core";
import { FundWallet } from "./donate/fund-wallet";
import { SecretBackup } from "./donate/secret-backup";

type Props = { programId: string; escrowContractId: string; currency: Currency };
type Step = "idle" | "faucet" | "sending" | "recording";
/** Which wallet pays: the passkey smart wallet (fees sponsored, the default) or the donor's own Stellar account. */
type Payer = "passkey" | "stellar";

const STEP_LABEL: Record<Exclude<Step, "idle" | "sending">, [string, string]> = {
  faucet: ["Sending test USDC on Stellar…", "Mengirim USDC uji di Stellar…"],
  recording: ["Verifying on Stellar and registering your commitment…", "Memverifikasi di Stellar dan mendaftarkan komitmen Anda…"],
};
const SENDING_LABEL: Record<Payer, [string, string]> = {
  passkey: ["Confirm with your passkey, then sending…", "Konfirmasi dengan passkey, lalu mengirim…"],
  stellar: ["Confirm in your wallet, then sending…", "Konfirmasi di dompet Anda, lalu mengirim…"],
};
const INSUFFICIENT_ID = "Saldo USDC di dompet Anda tidak cukup. Ambil USDC uji dulu, atau kurangi jumlahnya.";

export function DonatePanel({ programId, escrowContractId, currency }: Props) {
  const wallet = useDonorWallet();
  const stellar = useDonorStellarWallet();
  const router = useRouter();
  const { t } = useLang();
  const [payer, setPayer] = useState<Payer>("passkey");
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null);

  const donated = (r: DonationReceipt) => {
    setReceipt(r);
    router.refresh();
  };

  if (receipt) {
    const { donation, note } = receipt;
    return (
      <section id="donate" className="card scroll-mt-20">
        <h2>{t("Thank you", "Terima kasih")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Your receipt code. Keep it to", "Kode kuitansi Anda. Simpan untuk")}{" "}
          <Link className="underline" href={`/lookup?code=${donation.receiptCode}`}>
            {t("look up your donation", "mengecek donasi Anda")}
          </Link>{" "}
          {t("later. It also appears under My donations on this device.", "nanti. Kode ini juga muncul di Donasiku pada perangkat ini.")}
        </p>
        <p data-testid="receipt-code" className="font-mono text-4xl font-semibold tracking-widest">
          {donation.receiptCode}
        </p>
        <p className="text-sm">
          {t(`${formatUsdc(donation.amountUsdc)} sent to the escrow.`, `${formatUsdc(donation.amountUsdc)} terkirim ke escrow.`)}{" "}
          <a className="underline" href={expert.tx(donation.txHash)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
          {donation.commitmentTxHash && (
            <>
              {" · "}
              <a className="underline" href={expert.tx(donation.commitmentTxHash)} target="_blank" rel="noreferrer">
                {t("Anonymous commitment registered", "Komitmen anonim terdaftar")}
              </a>
            </>
          )}
        </p>
        <SecretBackup note={note} receiptCode={donation.receiptCode} />
        <Button variant="outline" onClick={() => setReceipt(null)}>
          {t("Donate again", "Donasi lagi")}
        </Button>
      </section>
    );
  }

  const escrowNote = t(
    ". USDC goes straight into the escrow; stewards can release it only stage by stage.",
    ". USDC langsung masuk ke escrow; pengurus hanya bisa mencairkannya per tahap.",
  );
  const feeNote = t(
    "You pay a small XLM network fee from this account, and it needs a USDC trustline.",
    "Anda membayar biaya jaringan XLM yang kecil dari akun ini, dan akun ini perlu trustline USDC.",
  );

  let body: ReactNode;
  if (payer === "passkey" && !wallet.contractId) {
    const working = wallet.status === "working";
    body = (
      <>
        <p className="text-sm text-muted-foreground">
          {t(
            "Log in with a passkey to donate. Network fees are sponsored. Any donor, of any faith, can give to any house of worship.",
            "Masuk dengan passkey untuk berdonasi. Biaya jaringan ditanggung. Donatur dari agama apa pun bisa memberi ke rumah ibadah mana pun.",
          )}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" onClick={wallet.create} disabled={wallet.status !== "idle"}>
            {working ? t("Creating your wallet on Stellar…", "Membuat dompet Anda di Stellar…") : t("Create passkey wallet", "Buat dompet passkey")}
          </Button>
          <Button size="lg" variant="outline" onClick={wallet.connect} disabled={wallet.status !== "idle"}>
            {t("Use existing passkey", "Pakai passkey yang sudah ada")}
          </Button>
        </div>
        {wallet.status === "restoring" && <p className="text-sm text-muted-foreground">{t("Checking for a saved wallet…", "Mengecek dompet tersimpan…")}</p>}
        {wallet.error && (
          <p role="alert" className="text-sm text-destructive">
            {wallet.error}
          </p>
        )}
      </>
    );
  } else if (payer === "passkey") {
    const contractId = wallet.contractId!;
    body = (
      <DonateForm
        key={contractId}
        programId={programId}
        escrowContractId={escrowContractId}
        currency={currency}
        address={contractId}
        payer="passkey"
        send={(to, usdc) => wallet.sendUsdc(to, usdc)}
        onDonated={donated}
        intro={
          <p className="text-sm text-muted-foreground">
            {t("From passkey wallet", "Dari dompet passkey")}{" "}
            <a className="font-mono underline" href={expert.contract(contractId)} target="_blank" rel="noreferrer">
              {shortId(contractId)}
            </a>
            {escrowNote}
          </p>
        }
      />
    );
  } else if (!stellar.address) {
    body = (
      <>
        <p className="text-sm text-muted-foreground">
          {t(
            "Donate from your own Stellar account with Freighter: the browser extension on a computer, or the Freighter app on a phone.",
            "Berdonasi dari akun Stellar Anda sendiri dengan Freighter: ekstensi browser di komputer, atau aplikasi Freighter di HP.",
          )}{" "}
          {feeNote}
        </p>
        <Button size="lg" className="self-start" onClick={stellar.connect} disabled={stellar.connecting}>
          {stellar.connecting ? t("Connecting to Freighter…", "Menghubungkan ke Freighter…") : t("Connect Freighter", "Hubungkan Freighter")}
        </Button>
        {stellar.error && (
          <p role="alert" className="text-sm text-destructive">
            {stellar.error}
          </p>
        )}
      </>
    );
  } else {
    const address = stellar.address;
    body = (
      <DonateForm
        key={address}
        programId={programId}
        escrowContractId={escrowContractId}
        currency={currency}
        address={address}
        payer="stellar"
        send={(_escrow, usdc) => stellar.send(programId, usdc)}
        onDonated={donated}
        intro={
          <>
            <p className="text-sm text-muted-foreground">
              {t("From Stellar wallet", "Dari dompet Stellar")}{" "}
              <a className="font-mono underline" href={expert.account(address)} target="_blank" rel="noreferrer">
                {shortId(address)}
              </a>
              {escrowNote}
            </p>
            <p className="text-sm text-muted-foreground">
              {feeNote}{" "}
              <button type="button" className="underline" onClick={stellar.disconnect}>
                {t("Use another account", "Pakai akun lain")}
              </button>
            </p>
          </>
        }
      />
    );
  }

  return (
    <section id="donate" className="card scroll-mt-20">
      <h2>{t("Donate", "Donasi")}</h2>
      <fieldset className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:gap-4">
        <legend className="mb-1 text-muted-foreground">{t("Pay with", "Bayar dengan")}</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="donate-payer" checked={payer === "passkey"} onChange={() => setPayer("passkey")} />
          {t("Passkey wallet (fees paid for you)", "Dompet passkey (biaya ditanggung)")}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="donate-payer" checked={payer === "stellar"} onChange={() => setPayer("stellar")} />
          {t("Stellar wallet (Freighter)", "Dompet Stellar (Freighter)")}
        </label>
      </fieldset>
      {body}
    </section>
  );
}

/** Balance, amount, donate button and funding box for one paying address (passkey C-address or Stellar G-address). */
function DonateForm(props: {
  programId: string;
  escrowContractId: string;
  currency: Currency;
  address: string;
  payer: Payer;
  send: SendUsdc;
  onDonated: (receipt: DonationReceipt) => void;
  intro: ReactNode;
}) {
  const { programId, escrowContractId, currency, address, payer, send, onDonated, intro } = props;
  const { t } = useLang();
  const rate = useFiatRate(currency);
  const [amount, setAmount] = useState(5);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [faucetTx, setFaucetTx] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  // The donor's "Living in" from their profile (kept on this device). Shared as a country only if they keep this on.
  const country = donorCountryOf(useDonorProfile().livingIn);
  const [shareCountry, setShareCountry] = useState(true);

  const refreshBalance = useCallback(async () => {
    try {
      setBalance((await api<{ usdc: number }>(`/api/balance?address=${address}`)).usdc);
    } catch {
      setBalance(null); // unknown: the transfer itself will still report a shortfall
    }
  }, [address]);

  useEffect(() => {
    let cancelled = false;
    api<{ usdc: number }>(`/api/balance?address=${address}`).then(
      (r) => !cancelled && setBalance(r.usdc),
      () => !cancelled && setBalance(null),
    );
    return () => {
      cancelled = true;
    };
  }, [address]);

  async function topUp() {
    setStep("faucet");
    setError(null);
    try {
      const json = await postJson<{ txHash: string }>("/api/faucet", { address });
      setFaucetTx(json.txHash);
      await refreshBalance();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setStep("idle");
    }
  }

  async function donate() {
    setError(null);
    if (balance !== null && amount > balance) return setError(t(INSUFFICIENT_USDC, INSUFFICIENT_ID));
    try {
      setStep("sending");
      const receipt = await donateWith({
        programId,
        escrowContractId,
        amount,
        send,
        country: shareCountry ? country : null,
        onRecording: () => setStep("recording"),
      });
      setStep("idle");
      onDonated(receipt);
    } catch (e) {
      setError(friendlyError(e));
      setStep("idle");
    }
  }

  const busy = step !== "idle";
  const tooMuch = balance !== null && amount > balance;
  return (
    <>
      {intro}
      <p className="text-sm" data-testid="wallet-balance">
        {t("Wallet balance:", "Saldo dompet:")} {balance === null ? "…" : formatUsdc(balance)}
      </p>
      <label className="field">
        {t("Amount (USDC)", "Jumlah (USDC)")}
        <input
          className="input"
          type="number"
          inputMode="decimal"
          min={0.01}
          step={0.01}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          aria-invalid={tooMuch}
        />
      </label>
      {rate && amount > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="idr-equivalent">
          ≈ {formatFiat(amount * rate.perUsdc, currency)} · 1 USDC ≈ {formatFiat(rate.perUsdc, currency)} ({rateSource(rate, t)})
        </p>
      )}
      {tooMuch && <p className="text-sm text-destructive">{t(INSUFFICIENT_USDC, INSUFFICIENT_ID)}</p>}
      {country && (
        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input type="checkbox" className="mt-1" checked={shareCountry} onChange={(e) => setShareCountry(e.target.checked)} disabled={busy} />
          <span>
            {t(
              `Count this gift under ${DONOR_COUNTRIES[country].en} in the house's donor-country totals. Only the country, never your name.`,
              `Hitung donasi ini untuk ${DONOR_COUNTRIES[country].id} di total negara penyumbang rumah ibadah. Hanya negaranya, tidak pernah nama Anda.`,
            )}
          </span>
        </label>
      )}
      <Button size="lg" className="self-start" onClick={donate} disabled={busy || !(amount > 0) || tooMuch}>
        {step === "sending"
          ? t(...SENDING_LABEL[payer])
          : step === "recording"
            ? t(...STEP_LABEL.recording)
            : t(`Donate ${formatUsdc(amount)}`, `Donasi ${formatUsdc(amount)}`)}
      </Button>
      <FundWallet address={address} onFunded={() => void refreshBalance()}>
        <Button size="lg" variant="outline" className="self-start" onClick={topUp} disabled={busy}>
          {step === "faucet" ? t(...STEP_LABEL.faucet) : t(`Get ${DEMO_FAUCET_USDC} test USDC`, `Ambil ${DEMO_FAUCET_USDC} USDC uji`)}
        </Button>
        {payer === "stellar" && (
          <p className="text-xs text-muted-foreground">
            {t(
              "The test USDC button works once this account trusts USDC (Circle, testnet).",
              "Tombol USDC uji berfungsi setelah akun ini memiliki trustline USDC (Circle, testnet).",
            )}
          </p>
        )}
        {faucetTx && (
          <p className="text-sm text-muted-foreground">
            {t("Test USDC received.", "USDC uji diterima.")}{" "}
            <a className="underline" href={expert.tx(faucetTx)} target="_blank" rel="noreferrer">
              {t("View transaction", "Lihat transaksi")}
            </a>
          </p>
        )}
      </FundWallet>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
