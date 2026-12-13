"use client";

import { Button } from "@/components/ui/button";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { WalletConnectPopup, WalletConnectStatus } from "@/components/wallet/walletconnect-notice";
import { expert } from "@/lib/config";

export default function LoginPage() {
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const busy = donor.status !== "idle";

  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">Sign in · Stellar testnet</p>
          <h1>Log in</h1>
          <p className="lead">Donors use a passkey on this device. Stewards sign with the Freighter wallet: the browser extension on a computer, or the Freighter app on a phone.</p>
        </div>
      </header>

      <section className="card">
        <h2>Donor: passkey</h2>
        <p className="card-note">A smart wallet secured by your device passkey. No seed phrase, and network fees are sponsored.</p>
        {donor.contractId ? (
          <>
            <p className="text-sm">
              Wallet{" "}
              <a className="mono break-all underline" href={expert.contract(donor.contractId)} target="_blank" rel="noreferrer">
                {donor.contractId}
              </a>
            </p>
            <Button size="lg" variant="outline" onClick={donor.disconnect} disabled={busy}>
              Log out
            </Button>
          </>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" onClick={donor.create} disabled={busy}>
              {donor.status === "working" ? "Waiting for passkey…" : "Create passkey wallet"}
            </Button>
            <Button size="lg" variant="outline" onClick={donor.connect} disabled={busy}>
              Use existing passkey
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
        <h2>Steward: Freighter</h2>
        <p className="card-note">Stewards approve stages together, 2 of 3. Approvals are signed with the Freighter wallet on Testnet.</p>
        <WalletConnectStatus />
        {steward.address ? (
          <>
            <p className="text-sm">
              Account{" "}
              <a className="mono break-all underline" href={expert.account(steward.address)} target="_blank" rel="noreferrer">
                {steward.address}
              </a>
            </p>
            <Button size="lg" variant="outline" onClick={steward.disconnect}>
              Log out
            </Button>
          </>
        ) : (
          <Button size="lg" onClick={steward.connect} disabled={steward.connecting}>
            {steward.connecting ? "Check Freighter (extension or phone app) to sign in…" : "Sign in with Freighter"}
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
