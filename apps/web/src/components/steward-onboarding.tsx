"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useStewardWallet } from "@/components/wallet/steward-wallet";

const FREIGHTER_URL = "https://www.freighter.app";

/**
 * First stop for someone arriving from the landing page's "Register a house of worship": explains what
 * registering means and signs the steward in right here, so the form appears without leaving the page.
 */
export function StewardOnboarding() {
  const steward = useStewardWallet();
  const missingFreighter = /not installed/i.test(steward.error ?? "");

  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">New program · Stellar testnet</p>
          <h1>Register a house of worship</h1>
          <p className="lead">
          Create a program for your mosque, church, temple or vihara. Donations wait in an escrow on Stellar and
          each stage is released only after 2 of your 3 stewards approve. This demo runs on Stellar testnet with
          test money.
        </p>
        </div>
      </header>

      <section className="card">
        <h2>Before you start</h2>
        <ol className="steps">
          <li>
            Install the{" "}
            <a className="underline" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
              Freighter wallet
            </a>{" "}
            browser extension and create an account. Stewards sign with it.
          </li>
          <li>In Freighter, switch the network to Testnet.</li>
          <li>Have the Stellar addresses (G…) of your two co-stewards ready.</li>
          <li>Sign in below. The program form opens right after.</li>
        </ol>
        <Button size="lg" onClick={steward.connect} disabled={steward.connecting}>
          {steward.connecting ? "Check Freighter to sign in…" : "Sign in with Freighter"}
        </Button>
        {steward.error && (
          <p role="alert" className="err">
            {steward.error}{" "}
            {missingFreighter && (
              <a className="underline" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
                Get Freighter
              </a>
            )}
          </p>
        )}
      </section>

      <p className="card-note">
        Just looking around?{" "}
        <Link className="underline" href="/dashboard">
          Browse programs
        </Link>{" "}
        to see escrow balances, stages and objections live, or{" "}
        <Link className="underline" href="/lookup">
          look up a donation
        </Link>
        .
      </p>
    </main>
  );
}
