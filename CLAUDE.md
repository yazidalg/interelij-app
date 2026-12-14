# intereliJ

Hackathon project for the Stellar "Build Your Bridge" hackathon. Code freeze Dec 17 2026, submit Dec 20.

## Open handoff (PR #1): read first
Owner actions are pending (migration, WalletConnect env, real-data QA, merge before the freeze). Go through them
with the owner before other work, and delete this section and the file when every box is ticked:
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
