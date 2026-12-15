# intereliJ

Hackathon project for the Stellar "Build Your Bridge" hackathon. Code freeze Dec 17 2026, submit Dec 20.

## Open handoff: read first
Owner actions are pending. Go through them with the owner (Yazid) before other work, one at a time, and tick them in
the handoff file; delete this section and the file when every box is ticked. Still open right now:
- Supabase migrations from PR #4 (house profiles), not applied yet. Apply both, in order, with the SQL editor or
  `supabase db push`, then check that `/houses/<id>` and `/board/house` load:
  1. `apps/web/supabase/migrations/20261216000001_houses.sql` (table `houses`)
  2. `apps/web/supabase/migrations/20261216000002_donor_country.sql` (`donations.donor_country`)
- Review and merge PR #4 (https://github.com/yazidalg/interelij-app/pull/4) before the Dec 17 freeze.
- The real-data QA items left from PR #1 (donor on a phone, anonymous objection, Freighter app sign-in, 2-of-3 release).

@docs/HANDOFF-PR1.md

## Before any work
- Read `docs/SPEC.md`. Build against its scope, demo flow and day-by-day plan.
- Must-haves come before should-haves and nice-to-haves. Do not add features outside the spec without asking.
- If a spike (Poseidon match, Groth16 on testnet, passkey signing, Gaian sandbox, Reflector IDR feed) fails, use the fallback in the spec's risk table and note it.

## Layout (planned)
- `apps/web/`: Next.js + TypeScript app and API route handlers (Trustless Work, Gaian, release signer)
- `contracts/`: Soroban contracts in Rust (registry, Groth16 verifier, Reflector rate snapshot)
- `circuits/`: Circom 2 + circomlib circuits, snarkjs Groth16 proving
- `docs/`: spec and architecture notes

## Rules
- Stellar testnet only. Never commit secrets or API keys; use `.env.local` and keep `.env.example` updated.
- Keep the demo path working end to end; add tests for contract and payout logic.
- Funds stay transparent on chain. ZK only hides which donor objects.
- No em dashes in user-facing copy.
