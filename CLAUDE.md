# intereliJ

Hackathon project for the Stellar "Build Your Bridge" hackathon. Code freeze Dec 17 2026, submit Dec 20.

## Open handoff: read first
Owner actions are pending. Go through them with the owner (Yazid) before other work, one at a time, and tick them in
the handoff file; delete this section and the file when every box is ticked. Still open right now:
- Deploy `main` to app.interelij.com (last production deploy predates PR #4), then check that `/houses/<id>` and
  `/board/house` load. The Vercel project `interelij-app` is not connected to GitHub yet: give the Vercel GitHub
  App access to this repo, connect it, and set its Root Directory to `apps/web`.
- The real-data QA items left from PR #1 (donor on a phone, anonymous objection, Freighter app sign-in, 2-of-3 release).

@docs/HANDOFF-PR1.md

## Before any work
- Read `docs/SPEC.md`. Build against its scope, demo flow and day-by-day plan.
- Must-haves come before should-haves and nice-to-haves. Do not add features outside the spec without asking.
- If a spike (Poseidon match, Groth16 on testnet, passkey signing, Gaian sandbox, Reflector IDR feed) fails, use the fallback in the spec's risk table and note it.

## Layout (planned)
- `apps/web/`: Next.js + TypeScript app and API route handlers (Trustless Work, Gaian, release signer)
- `apps/landing/`: the landing page at interelij.com (static Next.js export, Vercel project `interelij`, Root
  Directory `apps/landing`); imported from `yazidalg/interelij-landing-page` with its history
- `contracts/`: Soroban contracts in Rust (registry, Groth16 verifier, Reflector rate snapshot)
- `circuits/`: Circom 2 + circomlib circuits, snarkjs Groth16 proving
- `docs/`: spec and architecture notes

## Rules
- Stellar testnet only. Never commit secrets or API keys; use `.env.local` and keep `.env.example` updated.
- Keep the demo path working end to end; add tests for contract and payout logic.
- Funds stay transparent on chain. ZK only hides which donor objects.
- No em dashes in user-facing copy.
