# AGENTS.md

intereliJ: a stage-by-stage escrow for house-of-worship funds on Stellar **testnet**. What was built for Stellar Hacks
Full Orbit, with every contract id and tx hash: `README.md` (top section) and `docs/EVIDENCE.md`.

## Start the demo

```sh
pnpm install && cp apps/web/.env.example apps/web/.env.local   # then fill the values (each is commented)
pnpm dev                                                        # http://localhost:3000
```

The on-chain objection hold, end to end on testnet, with no browser: `pnpm --filter web demo:held`.

## Checks

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm contracts:test && pnpm build
pnpm --filter web e2e          # Playwright on real testnet, desktop and phone viewports
```

Contracts need Rust with the `wasm32v1-none` target and the Stellar CLI.

## Environment variables (names only; see `apps/web/.env.example`)

Stellar: `NEXT_PUBLIC_STELLAR_NETWORK`, `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE`, `NEXT_PUBLIC_STELLAR_RPC_URL`,
`NEXT_PUBLIC_STELLAR_HORIZON_URL`, `NEXT_PUBLIC_STELLAR_EXPERT_URL`, `NEXT_PUBLIC_USDC_ISSUER`,
`NEXT_PUBLIC_USDC_CONTRACT_ID`.

Keys and accounts: `RELEASE_SIGNER_SECRET`, `PAYOUT_ACCOUNT_PUBLIC_KEY`, `PAYOUT_ACCOUNT_SECRET`, `RELAY_SPONSOR_SECRET`,
`DEMO_FAUCET_SECRET`, `AUTH_SECRET`.

Contracts: `NEXT_PUBLIC_REGISTRY_CONTRACT_ID`, `NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID`, `STEWARD_ACCOUNT_WASM_HASH`,
`PRICE_GUARD_CONTRACT_ID`, `NEXT_PUBLIC_REFLECTOR_CONTRACT_ID`, `NEXT_PUBLIC_RATE_SNAPSHOT_CONTRACT_ID`.

Wallets: `NEXT_PUBLIC_WEBAUTHN_RP_ID`, `NEXT_PUBLIC_WEBAUTHN_RP_NAME`, `NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH`,
`NEXT_PUBLIC_WEBAUTHN_VERIFIER_CONTRACT_ID`, `NEXT_PUBLIC_SMART_ACCOUNT_RELAYER_URL`, `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`,
`OZ_CHANNELS_BASE_URL`, `OZ_CHANNELS_API_KEY`.

Services: `TRUSTLESS_WORK_API_URL`, `TRUSTLESS_WORK_API_KEY`, `GAIAN_API_URL`, `GAIAN_API_KEY`, `GAIAN_API_SECRET`,
`GAIAN_MODE`, `GAIAN_USER_ID`, `GAIAN_QR_STRING`, `GAIAN_MOCK_DEPOSIT_ADDRESS`, `GAIAN_WEBHOOK_SECRET`, `ONRAMP_MODE`,
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_INVOICE_BUCKET`.

Cross-chain (CCTP): `CCTP_IRIS_API_URL`, `NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL`, `NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL`,
`NEXT_PUBLIC_ETHEREUM_SEPOLIA_RPC_URL`, `CCTP_SPIKE_EVM_PRIVATE_KEY` (spike script only).

App: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_LANDING_URL`, `NEXT_PUBLIC_IDR_PER_USDC`.

## Layout

`apps/web` Next.js app and API routes; `contracts/contracts/{registry,steward-account,price-guard}` Soroban contracts;
`circuits` Circom objection circuit; `spikes` throwaway risk spikes; `docs` spec, spikes, evidence, market.
