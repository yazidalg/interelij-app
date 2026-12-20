"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useDonorStellarWallet } from "@/components/wallet/donor-stellar-wallet";
import { DEMO_FAUCET_USDC, expert } from "@/lib/config";
import { api, friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { formatFiat, type Currency } from "@/lib/asean";
import { useFiatRate } from "@/lib/use-rate";
import { formatUsdc } from "@/lib/program";
import { useDonorProfile } from "@/lib/donor-profile";
import { DONOR_COUNTRIES, donorCountryOf } from "@/lib/places";
import { Icon } from "./proto/icon";
import { ImportantBox, ReviewBox, Stepper } from "./proto/review-box";
import { donateWith, type DonationReceipt } from "./donate/donate-core";
import { CrossChainGive, clearPendingCrossChain, type CrossChainReady } from "./donate/cross-chain";
import { FundWallet } from "./donate/fund-wallet";
import { SecretBackup } from "./donate/secret-backup";
import { LogoLoader } from "@/components/ui/logo-loader";

// Giving, amount first, in three steps:
//   1. Amount   rupiah (or the program's currency) chips or a typed amount; USDC shown small
//   2. Confirm  review and an Important box, then one button that makes or reuses the passkey wallet, adds test
//               money when the wallet is short (testnet only, at most one faucet top-up) and sends
//   3. Receipt  receipt code and the private key; saving the key unlocks Done
// Donors who already hold a Stellar wallet switch to Freighter with a link. On the program page it opens as a sheet.

type Props = {
  programId: string;
  escrowContractId: string;
  currency: Currency;
  programName?: string;
  /** The rate the program's target was set at: the fallback while the live rate loads. */
  fiatPerUsdc: number;
  /** Version 2 programs: their registry, whose donate() moves the USDC and registers the commitment at once. */
  donateRegistryId?: string;
};
type Payer = "passkey" | "stellar";
type Phase = "idle" | "wallet" | "funding" | "sending" | "recording";

const PHASE_LABEL: Record<Exclude<Phase, "idle">, [string, string]> = {
  wallet: ["Setting up your giving wallet…", "Menyiapkan dompet donasi Anda…"],
  funding: ["Adding test money to your wallet…", "Menambahkan uang uji ke dompet Anda…"],
  sending: ["Confirm with your fingerprint or face, then sending…", "Konfirmasi dengan sidik jari atau wajah, lalu mengirim…"],
  recording: ["Checking on Stellar and saving your anonymous key…", "Memeriksa di Stellar dan menyimpan kunci anonim Anda…"],
};

/** Chips in the program's currency: fixed rupiah amounts, else about 1, 3 and 5 USDC rounded to two digits. */
function chipsFor(currency: Currency, perUsdc: number): number[] {
  if (currency === "IDR") return [20_000, 50_000, 100_000];
  return [1, 3, 5].map((u) => {
    const v = u * perUsdc;
    const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / p) * p;
  });
}

export function DonatePanel({ programId, escrowContractId, currency, programName, fiatPerUsdc, donateRegistryId }: Props) {
  const wallet = useDonorWallet();
  const stellar = useDonorStellarWallet();
  const router = useRouter();
  const { t } = useLang();
  const rate = useFiatRate(currency);
  const per = rate?.perUsdc ?? fiatPerUsdc;
  const chips = chipsFor(currency, per);
  const money = (n: number) => formatFiat(n, currency);
  const country = donorCountryOf(useDonorProfile().livingIn);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [payer, setPayer] = useState<Payer>("passkey");
  const [fiat, setFiat] = useState(chips[1]);
  const [other, setOther] = useState("");
  const [shareCountry, setShareCountry] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null);
  const [saved, setSaved] = useState(false);
  // USDC brought from another chain (CCTP): the gift is exactly what landed in the donor's wallet.
  const [crossChain, setCrossChain] = useState<CrossChainReady | null>(null);

  // USDC moves on chain; cents are the smallest step shown.
  const usdc = crossChain ? crossChain.usdc : Math.round((fiat / per) * 100) / 100;
  const busy = phase !== "idle";
  const steps = [t("Amount", "Jumlah"), t("Confirm", "Konfirmasi"), t("Receipt", "Kuitansi")];
  const label = money(fiat);

  async function give() {
    setError(null);
    try {
      if (donateRegistryId && usdc < 1) {
        throw new Error(t("The smallest donation to this program is 1 USDC.", "Donasi terkecil untuk program ini adalah 1 USDC."));
      }
      let address: string | null;
      if (payer === "passkey") {
        setPhase("wallet");
        address = wallet.contractId ?? (await wallet.create());
        if (!address) throw new Error(wallet.error ?? t("Could not set up the wallet. Please try again.", "Dompet belum bisa disiapkan. Silakan coba lagi."));
      } else {
        address = stellar.address;
        if (!address) throw new Error(t("Connect Freighter first.", "Hubungkan Freighter dulu."));
      }
      // Testnet: top the wallet up from the demo faucet when it is short, once; larger gifts need real funding.
      setPhase("funding");
      const balance = await api<{ usdc: number }>(`/api/balance?address=${address}`).then(
        (r) => r.usdc,
        () => null,
      );
      if (balance !== null && balance < usdc) {
        if (usdc - balance > DEMO_FAUCET_USDC)
          throw new Error(
            t(
              `This is more than the ${DEMO_FAUCET_USDC} USDC of test money the demo adds. Pick a smaller amount.`,
              `Ini lebih dari ${DEMO_FAUCET_USDC} USDC uang uji yang ditambahkan demo. Pilih jumlah yang lebih kecil.`,
            ),
          );
        await postJson("/api/faucet", { address });
      }
      setPhase("sending");
      const r = await donateWith({
        programId,
        escrowContractId,
        amount: usdc,
        send:
          payer === "stellar"
            ? (_escrow, amount, commitment) => stellar.send(programId, amount, donateRegistryId ? commitment : undefined)
            : donateRegistryId
              ? (_escrow, amount, commitment) => wallet.donate(donateRegistryId, programId, amount, commitment)
              : (to, amount) => wallet.sendUsdc(to, amount),
        country: shareCountry ? country : null,
        onRecording: () => setPhase("recording"),
      });
      if (crossChain) {
        // Puts the burn and the mint on this receipt; the donation itself is already recorded.
        await postJson("/api/cctp/link", { burnTxHash: crossChain.burnTxHash, donationTxHash: r.donation.txHash }).catch(() => null);
        clearPendingCrossChain();
      }
      setReceipt(r);
      setSaved(false);
      setStep(2);
      router.refresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setPhase("idle");
    }
  }

  if (step === 2 && receipt) {
    const { donation, note } = receipt;
    return (
      <section id="donate" className="card scroll-mt-20">
        <Stepper steps={steps} at={2} />
        <h2>{t("Thank you", "Terima kasih")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Your receipt code. It also appears under", "Kode kuitansi Anda. Kode ini juga muncul di")}{" "}
          <Link className="underline" href="/give/mine">
            {t("My donations", "Donasiku")}
          </Link>{" "}
          {t("on this device.", "pada perangkat ini.")}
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
        </p>
        {crossChain && (
          <p className="text-sm text-muted-foreground" data-testid="cross-chain-receipt">
            {t(`Brought from ${crossChain.sourceChain} with Circle CCTP.`, `Dibawa dari ${crossChain.sourceChain} lewat Circle CCTP.`)}{" "}
            {crossChain.mintTxHash && (
              <a className="underline" href={expert.tx(crossChain.mintTxHash)} target="_blank" rel="noreferrer">
                {t("Mint on Stellar", "Mint di Stellar")}
              </a>
            )}
          </p>
        )}
        <SecretBackup note={note} receiptCode={donation.receiptCode} onSaved={() => setSaved(true)} />
        <Button
          size="lg"
          className="self-start"
          disabled={!saved}
          onClick={() => {
            setReceipt(null);
            setCrossChain(null);
            setStep(0);
          }}
        >
          {saved ? t("Done", "Selesai") : t("Save your key to finish", "Simpan kunci untuk selesai")}
        </Button>
      </section>
    );
  }

  return (
    <section id="donate" className="card scroll-mt-20">
      <Stepper steps={steps} at={step} />
      <h2>{programName ? t(`Give to ${programName}`, `Donasi untuk ${programName}`) : t("Donate", "Donasi")}</h2>

      {step === 0 ? (
        <>
          <div className="give-chips" role="group" aria-label={t("Amount", "Jumlah")}>
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip${fiat === c && !other ? " is-on" : ""}`}
                aria-pressed={fiat === c && !other}
                onClick={() => {
                  setOther("");
                  setFiat(c);
                  setCrossChain(null);
                }}
              >
                {money(c)}
              </button>
            ))}
          </div>
          <label className="field">
            {currency === "IDR" ? t("Other amount (Rp)", "Jumlah lain (Rp)") : t(`Other amount (${currency})`, `Jumlah lain (${currency})`)}
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              value={other}
              placeholder={money(chips[2])}
              onChange={(e) => {
                setOther(e.target.value);
                const n = Number(e.target.value);
                if (n > 0) setFiat(n);
                setCrossChain(null);
              }}
            />
          </label>
          <p className="text-sm text-muted-foreground" data-testid="usdc-equivalent">
            {t(`≈ ${formatUsdc(usdc)} on Stellar`, `≈ ${formatUsdc(usdc)} di Stellar`)}
          </p>
          {country && (
            <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <input type="checkbox" className="mt-1" checked={shareCountry} onChange={(e) => setShareCountry(e.target.checked)} />
              <span>
                {t(
                  `Count this gift under ${DONOR_COUNTRIES[country].en} in the house's donor-country totals. Only the country, never your name.`,
                  `Hitung donasi ini untuk ${DONOR_COUNTRIES[country].id} di total negara penyumbang rumah ibadah. Hanya negaranya, tidak pernah nama Anda.`,
                )}
              </span>
            </label>
          )}
          <Button size="lg" onClick={() => setStep(1)} disabled={!(usdc >= 0.01)}>
            {t(`Continue with ${label}`, `Lanjut dengan ${label}`)}
          </Button>
          <button type="button" className="self-start text-sm underline text-muted-foreground" onClick={() => setPayer(payer === "passkey" ? "stellar" : "passkey")}>
            {payer === "passkey"
              ? t("I already use a Stellar wallet (Freighter)", "Saya sudah punya dompet Stellar (Freighter)")
              : t("Use fingerprint or face instead", "Pakai sidik jari atau wajah saja")}
          </button>
          <CrossChainGive
            recipient={payer === "passkey" ? wallet.contractId : stellar.address}
            prepareRecipient={payer === "passkey" ? () => wallet.create() : undefined}
            connectRecipient={payer === "stellar" ? () => void stellar.connect() : undefined}
            onReady={(r) => {
              setCrossChain(r);
              setOther("");
              setFiat(Math.round(r.usdc * per));
              setStep(1);
            }}
          />
        </>
      ) : (
        <>
          <ReviewBox
            title={t("Review your gift", "Periksa donasi Anda")}
            rows={[
              [t("Amount", "Jumlah"), `${label} (≈ ${formatUsdc(usdc)})`],
              ...(programName ? [[t("Program", "Program"), programName] as [string, string]] : []),
              [t("Pay with", "Bayar dengan"), payer === "passkey" ? t("Fingerprint or face", "Sidik jari atau wajah") : "Freighter"],
              [t("Network fee", "Biaya jaringan"), payer === "passkey" ? t("Paid for you", "Ditanggung") : t("Small XLM fee from your account", "Biaya XLM kecil dari akun Anda")],
            ]}
          />
          <ImportantBox
            title={t("Important", "Penting")}
            items={[
              t(
                `${label} leaves your wallet now and goes into this program's escrow on Stellar. It cannot be taken back.`,
                `${label} keluar dari dompet Anda sekarang dan masuk ke escrow program ini di Stellar. Tidak bisa ditarik kembali.`,
              ),
              t("It is released only stage by stage, when 2 of 3 stewards sign.", "Dana hanya cair per tahap, saat 2 dari 3 pengurus menandatangani."),
              t(
                "This is Stellar's test network: if your wallet is short, free test money is added first. No real money moves.",
                "Ini jaringan uji Stellar: jika saldo kurang, uang uji gratis ditambahkan dulu. Tidak ada uang sungguhan yang berpindah.",
              ),
            ]}
          />
          {payer === "stellar" && !stellar.address ? (
            <Button size="lg" onClick={stellar.connect} disabled={stellar.connecting}>
              {stellar.connecting && <LogoLoader inline size={16} />}
              {stellar.connecting ? t("Connecting to Freighter…", "Menghubungkan ke Freighter…") : t("Connect Freighter", "Hubungkan Freighter")}
            </Button>
          ) : (
            <Button size="lg" onClick={give} disabled={busy}>
              {busy && <LogoLoader inline size={16} />}
              {busy
                ? t(...PHASE_LABEL[phase as Exclude<Phase, "idle">])
                : payer === "passkey"
                  ? t(`Give ${label} with fingerprint or face`, `Donasi ${label} dengan sidik jari atau wajah`)
                  : t(`Give ${label} with Freighter`, `Donasi ${label} dengan Freighter`)}
            </Button>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button type="button" className="text-sm underline text-muted-foreground" onClick={() => setStep(0)} disabled={busy}>
              {t("Change the amount", "Ubah jumlah")}
            </button>
            {payer === "passkey" && !wallet.contractId && (
              <button type="button" className="text-sm underline text-muted-foreground" onClick={() => void wallet.connect()} disabled={busy || wallet.status !== "idle"}>
                {t("I've given before on this device", "Saya pernah berdonasi di perangkat ini")}
              </button>
            )}
          </div>
          {(error || stellar.error) && (
            <p role="alert" className="text-sm text-destructive">
              {error ?? stellar.error}
            </p>
          )}
          {/* Holders of real test USDC, or the simulated local-currency top-up: folded, most donors never need it. */}
          {(payer === "passkey" ? wallet.contractId : stellar.address) && <FundWallet address={(payer === "passkey" ? wallet.contractId : stellar.address)!} />}
        </>
      )}
    </section>
  );
}

/** The donate flow over the page: a bottom sheet on phones, a centred dialog on wide screens. */
export function DonateSheet({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  const { t } = useLang();
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="donate-sheet" role="dialog" aria-modal="true" aria-label={t("Donate", "Donasi")}>
      <button type="button" className="donate-scrim" aria-label={t("Close", "Tutup")} onClick={onClose} />
      <div className="donate-sheet-in">
        <button type="button" className="donate-close" aria-label={t("Close", "Tutup")} onClick={onClose}>
          <Icon name="close" />
        </button>
        <DonatePanel {...props} />
      </div>
    </div>
  );
}
