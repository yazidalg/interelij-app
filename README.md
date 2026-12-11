# intereliJ

A shared vault for cross-border religious community funds on Stellar. Diaspora donations are held in a multi-release escrow, released stage by stage only after M of N stewards approve, donors can object anonymously with ZK proofs, and every step is verifiable on chain.

Built for the Stellar "Build Your Bridge" hackathon. Testnet only. Scope and plan: [`docs/SPEC.md`](docs/SPEC.md).

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js (App Router, TypeScript, Tailwind, shadcn/ui) app and API route handlers |
| `contracts` | Soroban Rust workspace (`registry` contract) |
| `circuits` | Circom 2 + circomlib circuits, snarkjs Groth16 |
| `docs` | Spec and architecture notes |

## Prerequisites

- Node 22+ and pnpm 11 (`corepack enable` picks up the pinned version)
- Rust stable with the `wasm32v1-none` target: `rustup target add wasm32v1-none`
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) for building and deploying contracts
- [circom 2](https://docs.circom.io/getting-started/installation/) only when compiling circuits

## Setup

```sh
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then fill in values
```

## Web app

```sh
pnpm dev          # http://localhost:3000
pnpm lint
pnpm typecheck
pnpm test         # vitest: route handlers and Stellar event parsing
pnpm build
```

Without Supabase env the app stores programs and donations in `apps/web/.data/store.json`. To use Supabase, run `apps/web/supabase/migrations/*.sql` and set the Supabase vars.

### Demo so far (Dec 8 to 9 scope)

1. `/login`: donors create a passkey wallet; stewards connect Freighter (set to Testnet).
2. `/programs/new` (as a steward): fill the form, add two more steward G-addresses, create. The server creates the 2-of-3 approver account and the Trustless Work escrow.
3. On the program page (as a donor): "Get 10 test USDC", then "Donate". You get a receipt code like `IJ-7K3F`.
4. The program page shows escrow balance, stages and Stellar Expert links.

Add shadcn components from `apps/web`: `pnpm dlx shadcn@latest add <component>`.

## Contracts

```sh
cd contracts
cargo test
stellar contract build
# deploy to testnet (needs a funded identity: stellar keys generate dev --network testnet --fund)
stellar contract deploy --wasm target/wasm32v1-none/release/registry.wasm --source dev --network testnet
```

Root shortcuts: `pnpm contracts:test`, `pnpm contracts:build`, `pnpm contracts:lint`.

## Circuits

```sh
pnpm --filter circuits check     # snarkjs + circomlib resolve
pnpm --filter circuits compile   # needs circom on PATH, outputs to circuits/build/
```

## CI

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests: web lint, typecheck and build; circuits dependency check; contracts fmt, clippy, test and wasm build.
