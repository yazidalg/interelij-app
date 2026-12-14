# API routes

All routes are Next.js route handlers under `apps/web/src/app/api`. **Steward** routes need the session cookie from sign-in; the rest are public. Responses are JSON; errors come back as `{ "error": "…" }` with a 4xx or 5xx status.

## Sign-in

| Route | Method | Auth | What |
|---|---|---|---|
| `/api/auth/challenge` | POST | | A SEP-10 style challenge transaction for the steward to sign in Freighter |
| `/api/auth/verify` | POST | | Checks the signed challenge and sets the session cookie |
| `/api/auth/session` | GET | | The signed-in steward, if any |
| `/api/auth/logout` | POST | | Clears the session |

## Programs and donations

| Route | Method | Auth | What |
|---|---|---|---|
| `/api/programs` | GET | | All programs |
| `/api/programs` | POST | steward | Create a program: approver account, escrow and registry entry |
| `/api/programs/[id]` | GET | | One program with its on-chain state |
| `/api/programs/[id]/donations` | GET, POST | | List donations; record a donation after checking its transfer on chain, and register its commitment |
| `/api/programs/[id]/leaves` | GET | | The program's Merkle tree leaves, for building an objection proof |

## Stages

| Route | Method | Auth | What |
|---|---|---|---|
| `…/stages/[stage]/request` | POST | steward | Request a stage with an invoice: opens the objection window |
| `…/stages/[stage]/objections` | POST | | Relay an anonymous objection proof to the registry |
| `…/stages/[stage]/approval` | POST | steward | Get the pending approval transaction to sign (created or rebuilt as needed) |
| `…/stages/[stage]/approval/sign` | POST | steward | Add a signature; on the second one, submit, release and start the payout |
| `…/stages/[stage]/release` | POST | steward | Retry a release or payout that did not finish |
| `…/stages/[stage]/payout` | POST | | Poll the payout order and return the updated stage |
| `…/stages/[stage]/report` | POST | steward | Post the stage report (multipart: receipts and photos) |

`…` is `/api/programs/[id]`. Stages are numbered from 0.

## Wallets and helpers

| Route | Method | What |
|---|---|---|
| `/api/relay` | POST | Pays fees for a donor wallet's deploy or USDC transfer |
| `/api/faucet` | POST | Sends 10 test USDC to a wallet (testnet demo only) |
| `/api/balance` | GET | Testnet USDC balance of a `G…` or `C…` address |
| `/api/lookup` | GET | Find a donation by receipt code (rate limited per client) |
| `/api/rate` | GET | Live rupiah per USDC (market rate, not an oracle) |
| `/api/places` | GET | Indonesian city and regency search for the donor app |
