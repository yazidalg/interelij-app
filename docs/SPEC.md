# intereliJ: Hackathon Spec (v1, Dec 5 2026)

Canonical, editable version: https://claude.ai/artifact/WATyCwhik2NtwtYdvhGsEh (Claude Doc). This file is a copy for build threads; if they differ, the Doc wins.

Stellar "Build Your Bridge" hackathon. Submissions open Dec 8, 8 PM WIB. Deadline Dec 21, 9:59 AM WIB. Code freeze Dec 17, submit Dec 20.

## One-liner
intereliJ is a shared vault for cross-border religious community funds. Money from the diaspora is released to a house of worship in Indonesia only after several stewards approve each stage, donors can object anonymously with ZK proofs, and anyone can verify every step on Stellar.

## Problem
- Diaspora donors send money home for mosque, church, temple and vihara projects but cannot see where it goes.
- One treasurer usually controls the account, so trust rests on one person.
- Anonymous donors lose any voice in oversight.
- Existing tools (Masjidku, church cash apps) are bookkeeping, not enforcement.
Focus: program/project funds, not daily cash.

## What it does
| Role | Where |
|---|---|
| Hold funds per stage | Trustless Work multi-release escrow |
| Govern: M of N stewards approve | Trustless Work V2 approvers + approvalsTarget |
| Anonymous donor objection, one per donor per stage | Circom + Groth16, Soroban verifier |
| Fair payout: USDC to IDR to vendor QR, rate checked | Gaian API + Reflector |
| Record publicly | Stellar ledger, dashboard, Stellar Expert links |
On chain it is USDC; rupiah only at the edge via Gaian.

## Demo flow
1. Passkey login (Smart Account Kit), fees sponsored via OpenZeppelin Stellar Channels.
2. Steward creates program, "Collective trust 2 of 3" preset, rupiah target, two stages. Backend creates escrow: 3 approvers, target 2, receiver = payout G-account.
3. Donor sends testnet USDC; browser registers Poseidon commitment in registry; anonymous receipt code (IJ-7K3F) + secret backup.
4. Steward requests stage 1 with invoice upload; objection window opens.
5. Donor objects with in-browser ZK proof; nullifier blocks second objection (shown live). Threshold (e.g. 1/3 of donors) holds the stage.
6. 2 of 3 stewards approve (firm confirm screen).
7. Backend releases to payout account, runs Gaian: quote, compare with Reflector USD/IDR (hold if gap > ~3%), order, send, verify. Rupiah to store QR.
8. Public dashboard: funds, stages, approvers, objection count, rate vs oracle, rupiah paid, invoices, tx links, lookup by code.

## Stellar components
Stellar testnet + Soroban; Trustless Work V2; Smart Account Kit; ZK on Soroban (BN254 + Poseidon host fns, groth16_verifier example); Reflector; Gaian API v2 sandbox; testnet USDC; OZ Stellar Channels; Stellar Expert.
Fystack: not used unless their team confirms Stellar testnet support. Not required.

## Scope
Must-have: passkey login; create program (2-of-3, two stages); donate + commitment + receipt; request stage + invoice; ZK objection with nullifier; 2-of-3 approve + release; Gaian sandbox payout; public dashboard + lookup.
Should-have (if on track by Dec 14): Reflector rate guard; rupiah target via Reflector; objection threshold enforces hold.
Nice-to-have: other 3 presets; steward notifications; dispute resolver; English toggle.
Out of scope: mainnet, on-ramp, zakat, full KYC, private fund flows.

## Architecture
- Frontend: Next.js + TS, Tailwind, shadcn/ui, mobile first; reuse landing page (GSAP, Motion, NumberFlow, Three.js).
- Backend: Next.js route handlers; Trustless Work + Gaian APIs; release signer + payout account.
- Contracts (Rust/Soroban): registry (commitments, Merkle root, nullifiers, Groth16 verify), Reflector rate snapshots.
- Circuits: Circom 2 + circomlib, snarkjs Groth16 in browser.
- Data: Supabase Postgres + Storage. Hosting: Vercel.

## Risks / day-1 spikes
- Poseidon params Soroban vs circomlib must match.
- Groth16 verify within Soroban tx limits (fallback: smaller tree).
- Trustless Work XDR signing with passkey C-accounts (fallback: stewards use Freighter).
- Gaian sandbox: Stellar testnet + QRIS support (fallback: sandbox test QR, stated openly). Quote expires in 120s, so approval happens in escrow first.
- Reflector IDR feed may not exist (fallback: USDC/USD only, no false IDR claim).
- Commitment + deposit in one tx (fallback: backend registers after verifying deposit, stated openly).
- Weak anonymity with ~5 demo donors (acknowledge in pitch).

## Build plan
- Dec 5-6: lock spec; repo, CI, Vercel, Supabase, testnet accounts, Gaian + Trustless Work keys; send questions to Gaian/Fystack.
- Dec 7: spikes (Poseidon, Groth16 on testnet, TW escrow via API, passkey signing, Reflector feed).
- Dec 8: login, program creation, escrow with 3 approvers.
- Dec 9: donation, receipt code, commitment registration.
- Dec 10: circuit + registry contract, nullifier.
- Dec 11: request stage, invoice upload, objection UI.
- Dec 12: approval queue, 2 of 3, release.
- Dec 13: Gaian payout end to end.
- Dec 14: dashboard + lookup. FULL DEMO PATH WORKS.
- Dec 15: Reflector guard + rupiah target.
- Dec 16: polish, errors, mobile, seed demo data.
- Dec 17: README, diagram, tests, final deploy. CODE FREEZE.
- Dec 18-19 deck + video; Dec 20 submit.

## Workstreams
1. Contracts and ZK  2. Escrow and payout backend  3. Frontend app  4. Deck and video (from Dec 18)
