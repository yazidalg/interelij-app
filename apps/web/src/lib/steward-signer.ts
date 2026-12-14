"use client";

import type { StellarWalletsKit as Kit } from "@creit.tech/stellar-wallets-kit/sdk";
import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";
import { publicConfig } from "@/lib/config";

// How stewards sign: Freighter, through Stellar Wallets Kit, in every real build.
// - Computer: the Freighter browser extension (the kit's Varial module; Freighter is now also called Varial).
// - Phone: the Freighter mobile app over WalletConnect. In Safari or Chrome the WalletConnect sheet deep-links to
//   the app; inside Freighter mobile's own browser the app answers directly.
//   WalletConnect needs NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID (cloud.reown.com). Without it only the extension
//   works, and the app shows a warning (see walletConnectReady and <WalletConnectNotice>).
// A local end-to-end test build (NEXT_PUBLIC_E2E_TEST_SIGNER=1) swaps in a test signer that asks the Playwright
// process to sign with the seed steward keys; the keys never enter the page. The flag is inlined at build time,
// so other builds drop the test signer entirely, and next.config.ts refuses to build production with it set.

export interface StewardSigner {
  /** Asks for the account to use (Freighter's access prompt); throws with a user-facing message. */
  connect(): Promise<string>;
  signTransaction(xdr: string, address: string): Promise<string>;
}

/** True when this build can reach the Freighter mobile app (the WalletConnect project id is set). */
export const walletConnectReady = !!publicConfig.walletConnectProjectId;

const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const isTestnet = publicConfig.networkPassphrase === TESTNET_PASSPHRASE;

type Loaded = { kit: typeof Kit; extension: ModuleInterface; walletConnect: ModuleInterface | null };
let loading: Promise<Loaded> | null = null;

// The kit touches window and localStorage, so it loads on first use in the browser, once.
function loadKit(): Promise<Loaded> {
  return (loading ??= (async () => {
    const [{ StellarWalletsKit }, { Networks }, { VarialModule }] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/types"),
      import("@creit.tech/stellar-wallets-kit/modules/varial"),
    ]);
    const extension = new VarialModule();
    let walletConnect: ModuleInterface | null = null;
    if (walletConnectReady) {
      const { WalletConnectModule, WalletConnectTargetChain } = await import("@creit.tech/stellar-wallets-kit/modules/wallet-connect");
      const origin = window.location.origin;
      walletConnect = new WalletConnectModule({
        projectId: publicConfig.walletConnectProjectId,
        metadata: { name: "intereliJ", description: "Steward sign-in and stage approvals", url: origin, icons: [`${origin}/favicon.ico`] },
        allowedChains: [isTestnet ? WalletConnectTargetChain.TESTNET : WalletConnectTargetChain.PUBLIC],
      });
    }
    StellarWalletsKit.init({
      modules: walletConnect ? [extension, walletConnect] : [extension],
      network: isTestnet ? Networks.TESTNET : Networks.PUBLIC,
    });
    return { kit: StellarWalletsKit, extension, walletConnect };
  })());
}

/** WalletConnect's sign client starts asynchronously; give it a few seconds before using it. */
async function ready(module: ModuleInterface) {
  for (let i = 0; i < 50; i++) {
    if (await module.isAvailable()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Could not reach WalletConnect. Check the connection and try again.");
}

const message = (e: unknown, fallback: string) =>
  e && typeof e === "object" && "message" in e && typeof e.message === "string" && e.message ? e.message : fallback;

const freighter: StewardSigner = {
  async connect() {
    const { kit, extension, walletConnect } = await loadKit();
    // The extension when it is there (computers). Phones have no extensions, and Freighter mobile's own
    // browser reports the extension as unavailable on purpose, so both go to WalletConnect.
    if (await extension.isAvailable()) {
      kit.setWallet(extension.productId);
      let address: string;
      try {
        ({ address } = await kit.fetchAddress());
      } catch (e) {
        throw new Error(message(e, "Freighter refused access"));
      }
      const net = await kit.getNetwork().catch((e: unknown) => {
        throw new Error(message(e, "Could not read the Freighter network"));
      });
      if (net.networkPassphrase !== publicConfig.networkPassphrase) throw new Error("Switch Freighter to Testnet, then try again.");
      return address;
    }
    if (!walletConnect) {
      throw new Error(
        "Freighter is not installed. On a computer, add the Freighter extension and reload. Signing in with the Freighter phone app is not set up on this site yet.",
      );
    }
    kit.setWallet(walletConnect.productId);
    await ready(walletConnect);
    try {
      return (await kit.fetchAddress()).address;
    } catch (e) {
      throw new Error(message(e, "Freighter did not connect. Open the Freighter app and try again."));
    }
  },
  async signTransaction(xdr, address) {
    const { kit, walletConnect } = await loadKit();
    let active: ModuleInterface;
    try {
      active = kit.selectedModule;
    } catch {
      throw new Error("Sign in with Freighter again, then retry.");
    }
    if (!active) throw new Error("Sign in with Freighter again, then retry.");
    if (walletConnect && active.productId === walletConnect.productId) await ready(walletConnect);
    try {
      const { signedTxXdr } = await kit.signTransaction(xdr, { networkPassphrase: publicConfig.networkPassphrase, address });
      return signedTxXdr;
    } catch (e) {
      throw new Error(message(e, "Freighter did not sign"));
    }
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
