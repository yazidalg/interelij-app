"use client";

import type { StellarWalletsKit as Kit } from "@creit.tech/stellar-wallets-kit/sdk";
import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";
import { publicConfig } from "@/lib/config";

// How Stellar wallets sign (stewards, and donors who pay from their own G account): Freighter, through
// Stellar Wallets Kit, in every real build.
// - Computer: the Freighter browser extension (the kit's Varial module; Freighter is now also called Varial).
// - Phone: the Freighter mobile app over WalletConnect. In Safari or Chrome the WalletConnect sheet deep-links to
//   the app; inside Freighter mobile's own browser the app answers directly.
//   WalletConnect needs NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID (cloud.reown.com). Without it only the extension
//   works, and the app shows a warning (see walletConnectReady and <WalletConnectNotice>).
// A local end-to-end test build (NEXT_PUBLIC_E2E_TEST_SIGNER=1) swaps in a test signer that asks the Playwright
// process to sign with the seed steward keys (or, for donors, a separate funded donor key); the keys never enter the
// page. The flag is inlined at build time, so other builds drop the test signer entirely, and next.config.ts refuses
// to build production with it set.

export interface WalletSigner {
  /** Asks for the account to use (Freighter's access prompt); throws with a user-facing message. */
  connect(): Promise<string>;
  signTransaction(xdr: string, address: string): Promise<string>;
  /**
   * Signs a Soroban authorization preimage (base64 HashIdPreimage XDR): the wallet hashes it and signs the hash with
   * the account key. Returns the 64-byte ed25519 signature, base64. Used for version 2 stage approvals.
   */
  signAuthEntry(preimage: string, address: string): Promise<string>;
}

/** @deprecated name kept for steward callers; same interface as WalletSigner. */
export type StewardSigner = WalletSigner;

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
        metadata: { name: "intereliJ", description: "Sign in, donations and stage approvals", url: origin, icons: [`${origin}/apple-icon.png`] },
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

/** The kit with a connected wallet (WalletConnect needs a moment to come back after a page load). */
async function connectedKit() {
  const { kit, walletConnect } = await loadKit();
  let active: ModuleInterface;
  try {
    active = kit.selectedModule;
  } catch {
    throw new Error("Connect Freighter again, then retry.");
  }
  if (!active) throw new Error("Connect Freighter again, then retry.");
  if (walletConnect && active.productId === walletConnect.productId) await ready(walletConnect);
  return kit;
}

const freighter: WalletSigner = {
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
        "Freighter is not installed. On a computer, add the Freighter extension and reload. Connecting the Freighter phone app is not set up on this site yet.",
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
    const kit = await connectedKit();
    try {
      const { signedTxXdr } = await kit.signTransaction(xdr, { networkPassphrase: publicConfig.networkPassphrase, address });
      return signedTxXdr;
    } catch (e) {
      throw new Error(message(e, "Freighter did not sign"));
    }
  },
  async signAuthEntry(preimage, address) {
    const kit = await connectedKit();
    try {
      const { signedAuthEntry } = await kit.signAuthEntry(preimage, { networkPassphrase: publicConfig.networkPassphrase, address });
      return signedAuthEntry;
    } catch (e) {
      throw new Error(message(e, "Freighter did not sign"));
    }
  },
};

// One bridge per role, so a donor test never signs with a steward key (and the other way round).
type Role = "steward" | "donor";
const BRIDGE: Record<Role, { address: string; sign: string; signAuthEntry: string }> = {
  steward: { address: "__e2eStewardAddress", sign: "__e2eStewardSign", signAuthEntry: "__e2eStewardSignAuthEntry" },
  donor: { address: "__e2eDonorAddress", sign: "__e2eDonorSign", signAuthEntry: "__e2eDonorSignAuthEntry" },
};
type BridgeFn = (arg?: string) => Promise<string>;

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

function bridge(role: Role, which: "address" | "sign" | "signAuthEntry"): BridgeFn {
  // Second guard after next.config.ts: only ever on a local server.
  if (!LOCAL_HOSTS.includes(window.location.hostname)) throw new Error("The e2e test signer only runs on localhost");
  const fn = (window as unknown as Record<string, BridgeFn | undefined>)[BRIDGE[role][which]];
  if (!fn) throw new Error(`E2E ${role} signer bridge is missing`);
  return fn;
}

const e2eTestSigner = (role: Role): WalletSigner => ({
  connect: () => bridge(role, "address")(),
  signTransaction: (xdr) => bridge(role, "sign")(xdr),
  signAuthEntry: (preimage) => bridge(role, "signAuthEntry")(preimage),
});

const e2e = process.env.NEXT_PUBLIC_E2E_TEST_SIGNER === "1";

/** Any Stellar wallet signing in this browser (donors paying from Freighter). */
export const walletSigner: WalletSigner = e2e ? e2eTestSigner("donor") : freighter;

/** Stewards: sign-in challenges and stage approvals. The same Freighter kit as walletSigner in real builds. */
export const stewardSigner: WalletSigner = e2e ? e2eTestSigner("steward") : freighter;
