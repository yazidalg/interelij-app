"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { DEMO_FAUCET_USDC, expert, shortId } from "@/lib/config";
import { INSUFFICIENT_USDC, api, friendlyError, postJson } from "@/lib/errors";
import { saveNote } from "@/lib/notes";
import { formatUsdc, type Donation } from "@/lib/program";
import { commitmentOf, encodeNote, randomFieldElement, type DepositNote } from "@/lib/zk";

type Props = { programId: string; escrowContractId: string };
type Step = "idle" | "faucet" | "sending" | "recording";

const STEP_LABEL: Record<Exclude<Step, "idle">, string> = {
  faucet: "Sending test USDC on Stellar…",
  sending: "Confirm with your passkey, then sending…",
  recording: "Verifying on Stellar and registering your commitment…",
};

export function DonatePanel({ programId, escrowContractId }: Props) {
  const wallet = useDonorWallet();
  const router = useRouter();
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
      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Donate</h2>
        <p className="text-sm text-muted-foreground">Log in with a passkey to donate. Network fees are sponsored.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" onClick={wallet.create} disabled={wallet.status !== "idle"}>
            {working ? "Creating your wallet on Stellar…" : "Create passkey wallet"}
          </Button>
          <Button size="lg" variant="outline" onClick={wallet.connect} disabled={wallet.status !== "idle"}>
            Use existing passkey
          </Button>
        </div>
        {wallet.status === "restoring" && <p className="text-sm text-muted-foreground">Checking for a saved wallet…</p>}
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
    if (balance !== null && amount > balance) return setError(INSUFFICIENT_USDC);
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
      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Thank you</h2>
        <p className="text-sm text-muted-foreground">
          Your receipt code. Keep it to{" "}
          <Link className="underline" href={`/lookup?code=${donation.receiptCode}`}>
            look up your donation
          </Link>{" "}
          later.
        </p>
        <p data-testid="receipt-code" className="font-mono text-4xl font-semibold tracking-widest">
          {donation.receiptCode}
        </p>
        <p className="text-sm">
          {formatUsdc(donation.amountUsdc)} sent to the escrow.{" "}
          <a className="underline" href={expert.tx(donation.txHash)} target="_blank" rel="noreferrer">
            View transaction
          </a>
          {donation.commitmentTxHash && (
            <>
              {" · "}
              <a className="underline" href={expert.tx(donation.commitmentTxHash)} target="_blank" rel="noreferrer">
                Anonymous commitment registered
              </a>
            </>
          )}
        </p>
        <SecretBackup note={note} receiptCode={donation.receiptCode} />
        <Button variant="outline" onClick={() => setReceipt(null)}>
          Donate again
        </Button>
      </section>
    );
  }

  const busy = step !== "idle";
  const tooMuch = balance !== null && amount > balance;
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-5">
      <h2 className="font-medium">Donate</h2>
      <p className="text-sm text-muted-foreground">
        From passkey wallet{" "}
        <a className="font-mono underline" href={expert.contract(contractId)} target="_blank" rel="noreferrer">
          {shortId(contractId)}
        </a>
        . USDC goes straight into the escrow; stewards can release it only stage by stage.
      </p>
      <p className="text-sm" data-testid="wallet-balance">
        Wallet balance: {balance === null ? "…" : formatUsdc(balance)}
      </p>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Amount (USDC)
        <input
          className="w-full rounded-lg border bg-background px-3 py-2 text-base"
          type="number"
          inputMode="decimal"
          min={0.01}
          step={0.01}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          aria-invalid={tooMuch}
        />
      </label>
      {tooMuch && <p className="text-sm text-destructive">{INSUFFICIENT_USDC}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" onClick={donate} disabled={busy || !(amount > 0) || tooMuch}>
          {step === "sending" || step === "recording" ? STEP_LABEL[step] : `Donate ${formatUsdc(amount)}`}
        </Button>
        <Button size="lg" variant="outline" onClick={topUp} disabled={busy}>
          {step === "faucet" ? STEP_LABEL.faucet : `Get ${DEMO_FAUCET_USDC} test USDC`}
        </Button>
      </div>
      {faucetTx && (
        <p className="text-sm text-muted-foreground">
          Test USDC received.{" "}
          <a className="underline" href={expert.tx(faucetTx)} target="_blank" rel="noreferrer">
            View transaction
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
  const download = () => {
    const blob = new Blob([`intereliJ donation ${receiptCode}\n${secret}\n`], { type: "text/plain" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `interelij-${receiptCode}.txt` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4">
      <h3 className="font-medium">Save your secret</h3>
      <p className="text-sm">
        This secret lets you object to a stage anonymously. It never leaves your device and we cannot recover it.
        Anyone who has it can object once per stage in your place, so keep it private.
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
          {copied ? "Copied" : "Copy secret"}
        </Button>
        <Button variant="outline" size="sm" onClick={download}>
          Download as file
        </Button>
      </div>
    </div>
  );
}
