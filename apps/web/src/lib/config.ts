// Public (browser-safe) config. NEXT_PUBLIC_* values are inlined at build time, so each is read by its literal name.
export const publicConfig = {
  networkPassphrase: process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015",
  rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org",
  horizonUrl: process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org",
  expertUrl: process.env.NEXT_PUBLIC_STELLAR_EXPERT_URL ?? "https://stellar.expert/explorer/testnet",
  usdcIssuer: process.env.NEXT_PUBLIC_USDC_ISSUER ?? "",
  usdcContractId: process.env.NEXT_PUBLIC_USDC_CONTRACT_ID ?? "",
  registryContractId: process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? "",
  /** Registry version 3 (atomic donate), the registry of new (version 2) programs. */
  registryV3ContractId: process.env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID ?? "",
  idrPerUsdc: Number(process.env.NEXT_PUBLIC_IDR_PER_USDC ?? 16300),
  /** The marketing site (separate repo and Vercel project). Empty: the logo stays inside the app. */
  landingUrl: process.env.NEXT_PUBLIC_LANDING_URL ?? "",
  /** WalletConnect (Reown) project id: lets stewards sign with the Freighter phone app. Empty: extension only. */
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "",
  smartAccount: {
    wasmHash: process.env.NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH ?? "",
    webauthnVerifier: process.env.NEXT_PUBLIC_WEBAUTHN_VERIFIER_CONTRACT_ID ?? "",
    relayerUrl: process.env.NEXT_PUBLIC_SMART_ACCOUNT_RELAYER_URL ?? "",
    rpName: process.env.NEXT_PUBLIC_WEBAUTHN_RP_NAME ?? "intereliJ",
  },
};

export const expert = {
  /** A G account, or a contract account (C..., e.g. a version 2 program's steward account): Stellar Expert's contract page. */
  account: (id: string) => `${publicConfig.expertUrl}/${id.startsWith("C") ? "contract" : "account"}/${id}`,
  contract: (id: string) => `${publicConfig.expertUrl}/contract/${id}`,
  tx: (hash: string) => `${publicConfig.expertUrl}/tx/${hash}`,
};

export const shortId = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

/** Demo-only faucet top-up for fresh donor wallets (POST /api/faucet). */
export const DEMO_FAUCET_USDC = 10;
