# Run it locally

## Prerequisites

* Node 22+ and pnpm 11 (`corepack enable`)
* A Supabase project
* Freighter set to Testnet
* For contracts: Rust with the `wasm32v1-none` target and the Stellar CLI

## Setup

```sh
pnpm install
cp apps/web/.env.example apps/web/.env.local   # fill in values; comments explain each one
npx supabase link --project-ref <ref> --workdir apps/web
npx supabase db push --linked --workdir apps/web
pnpm dev                                       # http://localhost:3000
```

Never commit `.env.local`. Keep `.env.example` updated when you add a variable.

## Demo data

```sh
pnpm --filter web seed
```

Creates a sample program with 5 donors on testnet and writes the steward and donor secrets to `apps/web/.data/seed.json`. Import the three steward secrets into Freighter (Testnet) to play each steward.

If the demo faucet runs low: `pnpm --filter web faucet:refill`.

## Checks

| Command | What |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Next route types and TypeScript |
| `pnpm test` | Vitest: API routes and libraries |
| `pnpm build` | Production build |
| `pnpm contracts:test` | Soroban registry contract tests |

## Styles

`apps/web/src/styles/proto.css` is generated from the prototype's `dashboard/styles.css` by `apps/web/scripts/scope-proto-css.mjs`. Do not edit it by hand; put app styles in `src/styles/proto-app.css`.
