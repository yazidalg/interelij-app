# intereliJ

Now competing in Stellar Hacks "Full Orbit" (DoraHacks). Deadline Dec 29 2026; aim for 23:59 UTC, though the
DoraHacks countdown is the official clock. The earlier "Build Your Bridge" phase is over: its Dec 17 code freeze and its
"no features outside the spec" rule no longer apply. Its final state is the git tag `build-your-bridge-final` (`6aa6bd0`).

## Full Orbit: how judging works
- Judges score only work done after Dec 14 2026 23:00 WIB. They clone, build and run the repo and check on-chain
  references; anything they cannot confirm counts as not done. Weights: Working product 30, Innovation 25, Market fit 25,
  Code quality 20.
- Every feature ships with tests, a working demo path, and real testnet contract IDs and tx hashes in `docs/EVIDENCE.md`.
- The plan has five items: 1 on-chain objection hold (custom account approver), 2 atomic donation plus commitment,
  3 multi-oracle price guard, 4 CCTP cross-chain donation, 5 market and regulatory docs. Each item gets a PR from a
  branch `full-orbit-<n>-<slug>` into `full-orbit` (git cannot hold both `full-orbit` and
  `full-orbit/...` branches).
- Each item starts with a throwaway spike in `spikes/`. Report PASS or FAIL to the owner after every spike. Items 1 and 4
  need the owner's OK before the real build.
- Verify every 2026 Stellar feature (custom accounts, delegated auth, OpenZeppelin smart accounts, Trustless Work
  contracts, CCTP, oracles) against the docs and the real source before designing against it, and record the findings in
  `docs/SPIKES.md` under "Full Orbit spikes". Never invent a contract ID, endpoint or domain number.

## Branches and deploys
- Do not touch `main` or production (app.interelij.com) until the owner says Build Your Bridge judging is safe. Deploy
  previews only, and ask before any production deploy.
- Existing programs (old registry, old multisig approver) must keep working. New behaviour applies only to new programs,
  chosen by a program version field (Supabase migration).

## Layout
- `apps/web/`: Next.js + TypeScript app and API route handlers (Trustless Work, Gaian, release signer)
- `apps/landing/`: the landing page at interelij.com (static Next.js export, Vercel project `interelij`, Root
  Directory `apps/landing`); imported from `yazidalg/interelij-landing-page` with its history
- `contracts/`: Soroban contracts in Rust (registry, Groth16 verifier, Reflector rate snapshot)
- `circuits/`: Circom 2 + circomlib circuits, snarkjs Groth16 proving
- `docs/`: spec and architecture notes (`docs/SPEC.md` describes the Build Your Bridge scope)

## Rules
- Stellar testnet only. Never commit secrets or API keys; use `.env.local` and keep `.env.example` updated (with a
  comment for every variable).
- Keep the demo path green: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm contracts:test`, `pnpm build`,
  `pnpm --filter web e2e`. Add tests for contract and payout logic.
- Money: no floating point for on-chain amounts. Use i128 stroops in contracts and bigint in TypeScript at the boundary.
- Funds stay transparent on chain. ZK only hides which donor objects.
- No em dashes in user-facing copy or docs.
- `src/styles/proto.css` is generated from `dashboard/styles.css` by `apps/web/scripts/scope-proto-css.mjs`. Do not
  edit it by hand; put app styles in `src/styles/proto-app.css`.
- Never put sample or made-up data in the app (no fake photos, names, donor cities). Donor anonymity is free and the
  default; do not gate it behind a paid plan.
- Use `stagePhase`/`PHASE` for any stage label; do not add another status mapping.
