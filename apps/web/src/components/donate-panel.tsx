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
import { ImportantBox, ReviewBox, Stepper } from "./proto/review-box";

/** `programName`: shown on the review step. */
type Props = { programId: string; escrowContractId: string; currency: Currency; programName?: string };
type Step = "idle" | "faucet" | "sending" | "recording";
/** Which wallet pays: the passkey smart wallet (fees sponsored, the default) or the donor's own Stellar account. */
type Payer = "passkey" | "stellar";

const STEP_LABEL: Record<Exclude<Step, "idle" | "sending">, [string, string]> = {
  faucet: ["Sending test USDC on Stellar…", "Mengirim USDC uji di Stellar…"],
  recording: ["Checking on Stellar and saving your anonymous key…", "Memeriksa di Stellar dan menyimpan kunci anonim Anda…"],
};
const SENDING_LABEL: Record<Payer, [string, string]> = {
  passkey: ["Confirm with your fingerprint or face, then sending…", "Konfirmasi dengan sidik jari atau wajah, lalu mengirim…"],
  stellar: ["Confirm in your wallet, then sending…", "Konfirmasi di dompet Anda, lalu mengirim…"],
};
const INSUFFICIENT_ID = "Saldo USDC di dompet Anda tidak cukup. Ambil USDC uji dulu, atau kurangi jumlahnya.";

export function DonatePanel({ programId, escrowContractId, currency, programName }: Props) {
  const wallet = useDonorWallet();
  const stellar = useDonorStellarWallet();
  const router = useRouter();
  const { t } = useLang();
  const [payer, setPayer] = useState<Payer>("passkey");
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null);
  // Three steps: amount (with wallet setup and funding), review, receipt.
  const [reviewing, setReviewing] = useState(false);
  const [saved, setSaved] = useState(false);
  const steps = [t("Amount", "Jumlah"), t("Review", "Periksa"), t("Receipt", "Kuitansi")];

  const donated = (r: DonationReceipt) => {
    setReceipt(r);
    setReviewing(false);
    setSaved(false);
    router.refresh();
  };

  if (receipt) {
    const { donation, note } = receipt;
    return (
      <section id="donate" className="card scroll-mt-20">
        <Stepper steps={steps} at={2} />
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
          {t(
            `${formatUsdc(donation.amountUsdc)} is now held safely for this program. It is released only stage by stage, when 2 of 3 stewards sign.`,
            `${formatUsdc(donation.amountUsdc)} kini ditahan aman untuk program ini. Dana hanya cair per tahap, saat 2 dari 3 pengurus menandatangani.`,
          )}{" "}
          <a className="underline" href={expert.tx(donation.txHash)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
          {donation.commitmentTxHash && (
            <>
              {" · "}
              <a className="underline" href={expert.tx(donation.commitmentTxHash)} target="_blank" rel="noreferrer">
                {t("Your anonymous key is registered", "Kunci anonim Anda terdaftar")}
              </a>
            </>
          )}
        </p>
        <SecretBackup note={note} receiptCode={donation.receiptCode} />
        {/* The key cannot be recovered: the donor confirms saving it before leaving the receipt. */}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          <span>{t("I saved my private key (file or copy)", "Saya sudah menyimpan kunci pribadi (file atau salinan)")}</span>
        </label>
        <Button variant="outline" className="self-start" disabled={!saved} onClick={() => setReceipt(null)}>
          {t("Done", "Selesai")}
        </Button>
      </section>
    );
  }

  const escrowNote = t(
    ". Your gift goes straight into this program's locked fund; stewards can release it only stage by stage.",
    ". Donasi Anda langsung masuk ke dana terkunci program ini; pengurus hanya bisa mencairkannya per tahap.",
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
            "Use your phone's fingerprint or face unlock to give. No app to install, no password, no fees. Any donor, of any faith, can give to any house of worship.",
            "Pakai sidik jari atau buka wajah di HP Anda untuk berdonasi. Tanpa aplikasi, tanpa kata sandi, tanpa biaya. Donatur dari agama apa pun bisa memberi ke rumah ibadah mana pun.",
          )}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" onClick={wallet.create} disabled={wallet.status !== "idle"}>
            {working ? t("Setting up your giving wallet…", "Menyiapkan dompet donasi Anda…") : t("Continue with fingerprint or face", "Lanjut dengan sidik jari atau wajah")}
          </Button>
          <Button size="lg" variant="outline" onClick={wallet.connect} disabled={wallet.status !== "idle"}>
            {t("I've given before on this device", "Saya pernah berdonasi di perangkat ini")}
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
        programName={programName}
        reviewing={reviewing}
        setReviewing={setReviewing}
        intro={
          <p className="text-sm text-muted-foreground">
            {t("Giving from your wallet", "Berdonasi dari dompet Anda")}{" "}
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
        programName={programName}
        reviewing={reviewing}
        setReviewing={setReviewing}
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
      <Stepper steps={steps} at={reviewing ? 1 : 0} />
      <h2>{t("Donate", "Donasi")}</h2>
      {body}
      {/* The fingerprint wallet is the default; donors who already hold a Stellar wallet switch here. */}
      <button type="button" className="self-start text-sm underline text-muted-foreground" onClick={() => setPayer(payer === "passkey" ? "stellar" : "passkey")}>
        {payer === "passkey"
          ? t("I already use a Stellar wallet (Freighter)", "Saya sudah punya dompet Stellar (Freighter)")
          : t("Use fingerprint or face instead", "Pakai sidik jari atau wajah saja")}
      </button>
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
  programName?: string;
  /** Step 2 of 3: the review screen instead of the amount form (state lives in DonatePanel's stepper). */
  reviewing: boolean;
  setReviewing: (on: boolean) => void;
}) {
  const { programId, escrowContractId, currency, address, payer, send, onDonated, intro, programName, reviewing, setReviewing } = props;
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
  // An empty wallet's only sensible next step is the test faucet, so it comes before the amount.
  const empty = balance === 0;
  const faucet = (
    <>
      <Button size="lg" variant={empty ? "default" : "outline"} className="self-start" onClick={topUp} disabled={busy}>
        {step === "faucet" ? t(...STEP_LABEL.faucet) : t(`Get ${DEMO_FAUCET_USDC} test USDC to try it`, `Ambil ${DEMO_FAUCET_USDC} USDC uji untuk mencoba`)}
      </Button>
      {payer === "stellar" && (
        <p className="text-xs text-muted-foreground">
          {t(
            "The test USDC button works once this account trusts USDC (Circle, testnet).",
            "Tombol USDC uji berfungsi setelah akun ini memiliki trustline USDC (Circle, testnet).",
          )}
        </p>
      )}
    </>
  );
  const fiat = rate && amount > 0 ? formatFiat(amount * rate.perUsdc, currency) : null;
  if (reviewing)
    return (
      <>
        <ReviewBox
          title={t("Review your gift", "Periksa donasi Anda")}
          rows={[
            [t("Amount", "Jumlah"), fiat ? `${formatUsdc(amount)} (≈ ${fiat})` : formatUsdc(amount)],
            ...(programName ? [[t("Program", "Program"), programName] as [string, string]] : []),
            [t("From", "Dari"), <span key="from" className="font-mono">{shortId(address)}</span>],
            [t("Network fee", "Biaya jaringan"), payer === "passkey" ? t("Paid for you", "Ditanggung") : t("Small XLM fee from your account", "Biaya XLM kecil dari akun Anda")],
            ...(country ? [[t("Country counted", "Negara dihitung"), shareCountry ? t(DONOR_COUNTRIES[country].en, DONOR_COUNTRIES[country].id) : t("Not shared", "Tidak dibagikan")] as [string, string]] : []),
          ]}
        />
        <ImportantBox
          title={t("Important", "Penting")}
          items={[
            t(
              `${formatUsdc(amount)} leaves your wallet now and goes into this program's escrow on Stellar. It cannot be taken back.`,
              `${formatUsdc(amount)} keluar dari dompet Anda sekarang dan masuk ke escrow program ini di Stellar. Tidak bisa ditarik kembali.`,
            ),
            t("It is released only stage by stage, when 2 of 3 stewards sign.", "Dana hanya cair per tahap, saat 2 dari 3 pengurus menandatangani."),
            t(
              "Next you get a receipt code and a private key. Save the key: it is the only way to object anonymously later.",
              "Setelah ini Anda mendapat kode kuitansi dan kunci pribadi. Simpan kuncinya: hanya itu cara berkeberatan secara anonim nanti.",
            ),
            t("This is Stellar's test network: no real money moves.", "Ini jaringan uji Stellar: tidak ada uang sungguhan yang berpindah."),
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="outline" onClick={() => setReviewing(false)} disabled={busy}>
            {t("Back", "Kembali")}
          </Button>
          <Button size="lg" onClick={donate} disabled={busy || !(amount > 0) || tooMuch}>
            {step === "sending"
              ? t(...SENDING_LABEL[payer])
              : step === "recording"
                ? t(...STEP_LABEL.recording)
                : t(`Donate ${formatUsdc(amount)}`, `Donasi ${formatUsdc(amount)}`)}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </>
    );
  return (
    <>
      {intro}
      <p className="text-sm" data-testid="wallet-balance">
        {t("Wallet balance:", "Saldo dompet:")} {balance === null ? "…" : formatUsdc(balance)}
      </p>
      {/* Beside the balance, not with the faucet button: once funded, that button folds into "Other ways". */}
      {faucetTx && (
        <p className="text-sm text-muted-foreground">
          {t("Test USDC received.", "USDC uji diterima.")}{" "}
          <a className="underline" href={expert.tx(faucetTx)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
        </p>
      )}
      {empty && (
        <div className="flex flex-col gap-2 rounded-lg border p-4">
          <p className="text-sm font-medium">
            {t(
              "Your wallet is empty. This demo runs on Stellar's test network, so start with free test money. No real money moves.",
              "Dompet Anda masih kosong. Demo ini berjalan di jaringan uji Stellar, jadi mulai dengan uang uji gratis. Tidak ada uang sungguhan yang berpindah.",
            )}
          </p>
          {faucet}
        </div>
      )}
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
          <span className="text-base font-medium text-foreground">≈ {formatFiat(amount * rate.perUsdc, currency)}</span> · 1 USDC ≈ {formatFiat(rate.perUsdc, currency)} ({rateSource(rate, t)})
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
      <Button size="lg" className="self-start" onClick={() => setReviewing(true)} disabled={busy || !(amount > 0) || tooMuch}>
        {t("Review gift", "Periksa donasi")}
      </Button>
      <FundWallet address={address} onFunded={() => void refreshBalance()}>
        {!empty && faucet}
      </FundWallet>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
