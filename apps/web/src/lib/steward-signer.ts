"use client";

import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { publicConfig } from "@/lib/config";

// How stewards sign: Freighter in every real build. A local end-to-end test build (NEXT_PUBLIC_E2E_TEST_SIGNER=1)
// swaps in a test signer that asks the Playwright process to sign with the seed steward keys; the keys never
// enter the page. The flag is inlined at build time, so other builds drop the test signer entirely, and
// next.config.ts refuses to build production with it set.

export interface StewardSigner {
  /** Asks for the account to use (Freighter's access prompt); throws with a user-facing message. */
  connect(): Promise<string>;
  signTransaction(xdr: string, address: string): Promise<string>;
}

const freighter: StewardSigner = {
  async connect() {
    if (!(await isConnected()).isConnected) throw new Error("Freighter is not installed. Add the Freighter extension and reload.");
    const r = await requestAccess();
    if (r.error) throw new Error(r.error.message ?? "Freighter refused access");
    const net = await getNetworkDetails();
    if (net.error) throw new Error(net.error.message ?? "Could not read the Freighter network");
    if (net.networkPassphrase !== publicConfig.networkPassphrase) throw new Error("Switch Freighter to Testnet, then try again.");
    return r.address;
  },
  async signTransaction(xdr, address) {
    const signed = await signTransaction(xdr, { networkPassphrase: publicConfig.networkPassphrase, address });
    if (signed.error) throw new Error(signed.error.message ?? "Freighter did not sign");
    return signed.signedTxXdr;
  },
};

type E2EBridge = { __e2eStewardAddress?: () => Promise<string>; __e2eStewardSign?: (xdr: string) => Promise<string> };

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

const e2eTestSigner: StewardSigner = {
  async connect() {
    // Second guard after next.config.ts: only ever on a local server.
    if (!LOCAL_HOSTS.includes(window.location.hostname)) throw new Error("The e2e test signer only runs on localhost");
    const w = window as unknown as E2EBridge;
    if (!w.__e2eStewardAddress) throw new Error("E2E test signer bridge is missing");
    return w.__e2eStewardAddress();
  },
  async signTransaction(xdr) {
    return (window as unknown as E2EBridge).__e2eStewardSign!(xdr);
  },
};

export const stewardSigner: StewardSigner = process.env.NEXT_PUBLIC_E2E_TEST_SIGNER === "1" ? e2eTestSigner : freighter;
