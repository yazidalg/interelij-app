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
pnpm build
```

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
