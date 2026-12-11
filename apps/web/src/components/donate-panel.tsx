"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { DEMO_FAUCET_USDC, expert, shortId } from "@/lib/config";
import { saveNote } from "@/lib/notes";
import { formatUsdc, type Donation } from "@/lib/program";
import { commitmentOf, encodeNote, randomFieldElement, type DepositNote } from "@/lib/zk";

type Props = { programId: string; escrowContractId: string };

export function DonatePanel({ programId, escrowContractId }: Props) {
  const wallet = useDonorWallet();
  const router = useRouter();
  const [amount, setAmount] = useState(5);
  const [step, setStep] = useState<"idle" | "faucet" | "sending" | "recording">("idle");
  const [error, setError] = useState<string | null>(null);
  const [faucetTx, setFaucetTx] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ donation: Donation; note: DepositNote } | null>(null);

  if (!wallet.contractId) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Donate</h2>
        <p className="text-sm text-muted-foreground">Log in with a passkey to donate. Network fees are sponsored.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={wallet.create} disabled={wallet.status !== "idle"}>
            Create passkey wallet
          </Button>
          <Button variant="outline" onClick={wallet.connect} disabled={wallet.status !== "idle"}>
            Use existing passkey
          </Button>
        </div>
        {wallet.error && <p className="text-sm text-destructive">{wallet.error}</p>}
      </section>
    );
  }

  async function topUp() {
    setStep("faucet");
    setError(null);
    try {
      const res = await fetch("/api/faucet", { method: "POST", body: JSON.stringify({ address: wallet.contractId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setFaucetTx(json.txHash);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStep("idle");
    }
  }

  async function donate() {
    setError(null);
    try {
      // The secret never leaves this browser; only Poseidon(secret, nullifier) goes to the server and chain.
      const note: DepositNote = { programId, secret: randomFieldElement(), nullifier: randomFieldElement() };
      saveNote(note);
      setStep("sending");
      const txHash = await wallet.sendUsdc(escrowContractId, amount);
      setStep("recording");
      const res = await fetch(`/api/programs/${programId}/donations`, {
        method: "POST",
        body: JSON.stringify({ txHash, commitment: commitmentOf(note).toString() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      saveNote(note, json.donation.receiptCode);
      setReceipt({ donation: json.donation, note });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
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
        <p className="font-mono text-4xl font-semibold tracking-widest">{donation.receiptCode}</p>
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
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-5">
      <h2 className="font-medium">Donate</h2>
      <p className="text-sm text-muted-foreground">
        From passkey wallet{" "}
        <a className="font-mono underline" href={expert.contract(wallet.contractId)} target="_blank" rel="noreferrer">
          {shortId(wallet.contractId)}
        </a>
        . USDC goes straight into the escrow; stewards can release it only stage by stage.
      </p>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Amount (USDC)
        <input
          className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
          type="number"
          min={0.01}
          step={0.01}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={donate} disabled={busy || !(amount > 0)}>
          {step === "sending" ? "Confirm with your passkey…" : step === "recording" ? "Recording…" : `Donate ${formatUsdc(amount)}`}
        </Button>
        <Button variant="outline" onClick={topUp} disabled={busy}>
          {step === "faucet" ? "Sending test USDC…" : `Get ${DEMO_FAUCET_USDC} test USDC`}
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
      {error && <p className="text-sm text-destructive">{error}</p>}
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
      <code className="break-all rounded bg-background p-2 text-xs">{secret}</code>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigator.clipboard.writeText(secret).then(() => setCopied(true))}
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
