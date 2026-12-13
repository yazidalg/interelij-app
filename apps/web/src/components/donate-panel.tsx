"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { DEMO_FAUCET_USDC, expert, shortId } from "@/lib/config";
import { INSUFFICIENT_USDC, api, friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { rateSource, useIdrRate } from "@/lib/use-rate";
import { saveNote } from "@/lib/notes";
import { formatIdr, formatUsdc, type Donation } from "@/lib/program";
import { commitmentOf, encodeNote, randomFieldElement, type DepositNote } from "@/lib/zk";

type Props = { programId: string; escrowContractId: string };
type Step = "idle" | "faucet" | "sending" | "recording";

const STEP_LABEL: Record<Exclude<Step, "idle">, [string, string]> = {
  faucet: ["Sending test USDC on Stellar…", "Mengirim USDC uji di Stellar…"],
  sending: ["Confirm with your passkey, then sending…", "Konfirmasi dengan passkey, lalu mengirim…"],
  recording: ["Verifying on Stellar and registering your commitment…", "Memverifikasi di Stellar dan mendaftarkan komitmen Anda…"],
};
const INSUFFICIENT_ID = "Saldo USDC di dompet Anda tidak cukup. Ambil USDC uji dulu, atau kurangi jumlahnya.";

export function DonatePanel({ programId, escrowContractId }: Props) {
  const wallet = useDonorWallet();
  const router = useRouter();
  const { t } = useLang();
  const rate = useIdrRate();
  const [amount, setAmount] = useState(5);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [faucetTx, setFaucetTx] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<{ donation: Donation; note: DepositNote } | null>(null);

  const refreshBalance = useCallback(async (address: string) => {
    try {
      setBalance((await api<{ usdc: number }>(`/api/balance?address=${address}`)).usdc);
    } catch {
      setBalance(null); // unknown: the transfer itself will still report a shortfall
    }
  }, []);

  useEffect(() => {
    if (!wallet.contractId) return;
    let cancelled = false;
    api<{ usdc: number }>(`/api/balance?address=${wallet.contractId}`).then(
      (r) => !cancelled && setBalance(r.usdc),
      () => !cancelled && setBalance(null),
    );
    return () => {
      cancelled = true;
    };
  }, [wallet.contractId]);

  if (!wallet.contractId) {
    const working = wallet.status === "working";
    return (
      <section id="donate" className="card scroll-mt-20">
        <h2>{t("Donate", "Donasi")}</h2>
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
      </section>
    );
  }

  const contractId = wallet.contractId;

  async function topUp() {
    setStep("faucet");
    setError(null);
    try {
      const json = await postJson<{ txHash: string }>("/api/faucet", { address: contractId });
      setFaucetTx(json.txHash);
      await refreshBalance(contractId);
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
      // The secret never leaves this browser; only Poseidon(secret, nullifier) goes to the server and chain.
      const note: DepositNote = { programId, secret: randomFieldElement(), nullifier: randomFieldElement() };
      saveNote(note);
      setStep("sending");
      const txHash = await wallet.sendUsdc(escrowContractId, amount);
      setStep("recording");
      const json = await postJson<{ donation: Donation }>(`/api/programs/${programId}/donations`, {
        txHash,
        commitment: commitmentOf(note).toString(),
      });
      saveNote(note, json.donation.receiptCode);
      setReceipt({ donation: json.donation, note });
      void refreshBalance(contractId);
      router.refresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setStep("idle");
    }
  }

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

  const busy = step !== "idle";
  const tooMuch = balance !== null && amount > balance;
  return (
    <section id="donate" className="card scroll-mt-20">
      <h2>{t("Donate", "Donasi")}</h2>
      <p className="text-sm text-muted-foreground">
        {t("From passkey wallet", "Dari dompet passkey")}{" "}
        <a className="font-mono underline" href={expert.contract(contractId)} target="_blank" rel="noreferrer">
          {shortId(contractId)}
        </a>
        {t(". USDC goes straight into the escrow; stewards can release it only stage by stage.", ". USDC langsung masuk ke escrow; pengurus hanya bisa mencairkannya per tahap.")}
      </p>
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
          ≈ {formatIdr(Math.round(amount * rate.idrPerUsdc))} · 1 USDC ≈ {formatIdr(Math.round(rate.idrPerUsdc))} ({rateSource(rate, t)})
        </p>
      )}
      {tooMuch && <p className="text-sm text-destructive">{t(INSUFFICIENT_USDC, INSUFFICIENT_ID)}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" onClick={donate} disabled={busy || !(amount > 0) || tooMuch}>
          {step === "sending" || step === "recording" ? t(...STEP_LABEL[step]) : t(`Donate ${formatUsdc(amount)}`, `Donasi ${formatUsdc(amount)}`)}
        </Button>
        <Button size="lg" variant="outline" onClick={topUp} disabled={busy}>
          {step === "faucet" ? t(...STEP_LABEL.faucet) : t(`Get ${DEMO_FAUCET_USDC} test USDC`, `Ambil ${DEMO_FAUCET_USDC} USDC uji`)}
        </Button>
      </div>
      {faucetTx && (
        <p className="text-sm text-muted-foreground">
          {t("Test USDC received.", "USDC uji diterima.")}{" "}
          <a className="underline" href={expert.tx(faucetTx)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function SecretBackup({ note, receiptCode }: { note: DepositNote; receiptCode: string }) {
  const secret = encodeNote(note);
  const [copied, setCopied] = useState(false);
  const { t } = useLang();
  const download = () => {
    const blob = new Blob([`intereliJ donation ${receiptCode}\n${secret}\n`], { type: "text/plain" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `interelij-${receiptCode}.txt` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4">
      <h3 className="font-medium">{t("Save your secret", "Simpan rahasia Anda")}</h3>
      <p className="text-sm">
        {t(
          "This secret lets you object to a stage anonymously. It never leaves your device and we cannot recover it. Anyone who has it can object once per stage in your place, so keep it private.",
          "Rahasia ini memungkinkan Anda mengajukan keberatan anonim untuk suatu tahap. Rahasia tidak pernah keluar dari perangkat Anda dan kami tidak bisa memulihkannya. Siapa pun yang memegangnya bisa mengajukan keberatan sekali per tahap atas nama Anda, jadi jaga kerahasiaannya.",
        )}
      </p>
      <code data-testid="secret" className="break-all rounded bg-background p-2 text-xs">
        {secret}
      </code>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            navigator.clipboard.writeText(secret).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? t("Copied", "Tersalin") : t("Copy secret", "Salin rahasia")}
        </Button>
        <Button variant="outline" size="sm" onClick={download}>
          {t("Download as file", "Unduh sebagai file")}
        </Button>
      </div>
    </div>
  );
}
