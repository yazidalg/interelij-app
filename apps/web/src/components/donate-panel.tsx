"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { DEMO_FAUCET_USDC, expert, shortId } from "@/lib/config";
import { formatUsdc, type Donation } from "@/lib/program";

type Props = { programId: string; escrowContractId: string };

export function DonatePanel({ programId, escrowContractId }: Props) {
  const wallet = useDonorWallet();
  const router = useRouter();
  const [amount, setAmount] = useState(5);
  const [step, setStep] = useState<"idle" | "faucet" | "sending" | "recording">("idle");
  const [error, setError] = useState<string | null>(null);
  const [faucetTx, setFaucetTx] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Donation | null>(null);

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
      setStep("sending");
      const txHash = await wallet.sendUsdc(escrowContractId, amount);
      // TODO(zk, next prompt): before or with this transfer, generate secret + nullifier in the browser,
      // compute commitment = Poseidon(secret, nullifier), register it in the registry contract, send it
      // to the donations route, and show the secret backup next to the receipt code.
      setStep("recording");
      const res = await fetch(`/api/programs/${programId}/donations`, { method: "POST", body: JSON.stringify({ txHash }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setReceipt(json.donation);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStep("idle");
    }
  }

  if (receipt) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Thank you</h2>
        <p className="text-sm text-muted-foreground">Your receipt code. Keep it to look up your donation later.</p>
        <p className="font-mono text-4xl font-semibold tracking-widest">{receipt.receiptCode}</p>
        <p className="text-sm">
          {formatUsdc(receipt.amountUsdc)} sent to the escrow.{" "}
          <a className="underline" href={expert.tx(receipt.txHash)} target="_blank" rel="noreferrer">
            View transaction
          </a>
        </p>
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
