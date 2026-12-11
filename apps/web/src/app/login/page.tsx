"use client";

import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { expert } from "@/lib/config";

export default function LoginPage() {
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const busy = donor.status !== "idle";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>

      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Donor: passkey</h2>
        <p className="text-sm text-muted-foreground">
          A smart wallet secured by your device passkey. No seed phrase, and network fees are sponsored.
        </p>
        {donor.contractId ? (
          <>
            <p className="text-sm">
              Wallet{" "}
              <a className="font-mono underline" href={expert.contract(donor.contractId)} target="_blank" rel="noreferrer">
                {donor.contractId}
              </a>
            </p>
            <Button variant="outline" onClick={donor.disconnect} disabled={busy}>
              Log out
            </Button>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button onClick={donor.create} disabled={busy}>
              {donor.status === "working" ? "Waiting for passkey…" : "Create passkey wallet"}
            </Button>
            <Button variant="outline" onClick={donor.connect} disabled={busy}>
              Use existing passkey
            </Button>
          </div>
        )}
        {donor.error && <p className="text-sm text-destructive">{donor.error}</p>}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-medium">Steward: Freighter</h2>
        <p className="text-sm text-muted-foreground">
          Stewards approve stages together, 2 of 3. Approvals are signed with the Freighter wallet on Testnet.
        </p>
        {steward.address ? (
          <>
            <p className="text-sm">
              Account{" "}
              <a className="font-mono underline" href={expert.account(steward.address)} target="_blank" rel="noreferrer">
                {steward.address}
              </a>
            </p>
            <Button variant="outline" onClick={steward.disconnect}>
              Log out
            </Button>
          </>
        ) : (
          <Button onClick={steward.connect} disabled={steward.connecting}>
            {steward.connecting ? "Check Freighter to sign in…" : "Sign in with Freighter"}
          </Button>
        )}
        {steward.error && <p className="text-sm text-destructive">{steward.error}</p>}
      </section>
    </main>
  );
}
