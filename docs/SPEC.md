# intereliJ: Hackathon Spec (v1, Dec 5 2026)

Canonical, editable version: https://claude.ai/artifact/WATyCwhik2NtwtYdvhGsEh (Claude Doc). This file is a copy for build threads; if they differ, the Doc wins.

v1.1 (Dec 11): updated after the day-1 spikes ([`SPIKES.md`](SPIKES.md)): multisig approver account instead of TW approvers, Freighter for stewards, Gaian mocked until the sandbox works, Reflector USD only. The Claude Doc still needs the same edits.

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
| Govern: M of N stewards approve | TW escrow `approver` = classic Stellar account with the stewards as signers (weight 1, master 0, thresholds M). The TW API has a single approver, no approvers list (spike 03) |
| Anonymous donor objection, one per donor per stage | Circom + Groth16, Soroban verifier |
| Fair payout: USDC to IDR to vendor QR, rate checked | Gaian API (behind a `GaianClient`, labelled mock while the sandbox returns 500s) + Reflector (USD only, no IDR feed) |
| Record publicly | Stellar ledger, dashboard, Stellar Expert links |
On chain it is USDC; rupiah only at the edge via Gaian.

## Demo flow
1. Donors log in with a passkey (Smart Account Kit), fees sponsored via OpenZeppelin Stellar Channels. Stewards log in with Freighter (TW approval XDRs need a G-address signer, spike 04).
2. Steward creates program, "Collective trust 2 of 3" preset, rupiah target, two stages. Backend creates the 2-of-3 approver account (3 steward signers, threshold 2) and the escrow: approver = that account, receiver = payout G-account.
3. Donor sends testnet USDC straight into the escrow; the browser makes the secret and Poseidon commitment, and the backend registers the commitment in the registry after verifying the deposit (stated openly); anonymous receipt code (IJ-7K3F) + secret backup.
4. Steward requests stage 1 with invoice upload; objection window opens.
5. Donor objects with in-browser ZK proof; nullifier blocks second objection (shown live). Threshold (e.g. 1/3 of donors) holds the stage.
6. 2 of 3 stewards approve (firm confirm screen): steward 1 signs the TW approval XDR in Freighter, steward 2 adds a signature and it is submitted. Stellar rejects one signature alone.
7. Backend releases to payout account, runs Gaian: quote, order, send, verify, poll status. Rupiah to store QR. While the sandbox is down this leg is a clearly labelled mock. Rate guard uses USD references only (no Reflector IDR feed).
8. Public dashboard: funds, stages, approvers, objection count, rate vs oracle, rupiah paid, invoices, tx links, lookup by code.

## Stellar components
Stellar testnet + Soroban; Trustless Work V2; classic multisig (approver account); Smart Account Kit (donors); Freighter (stewards); ZK on Soroban (BN254 + Poseidon host fns, groth16_verifier example); Reflector; Gaian API v2 sandbox; testnet USDC; OZ Stellar Channels; Stellar Expert.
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
Outcomes are in [`SPIKES.md`](SPIKES.md).
- Poseidon params Soroban vs circomlib must match. PASSED.
- Groth16 verify within Soroban tx limits (fallback: smaller tree). PASSED: ~31M of 400M instructions.
- Trustless Work XDR signing with passkey C-accounts (fallback: stewards use Freighter). FAILED: fallback in use.
- TW has no approvers list (found in spike 03). Adapted: approver is a classic multisig account.
- Gaian sandbox: Stellar testnet + QRIS support (fallback: sandbox test QR, stated openly). Quote expires in 120s, so approval happens in escrow first. FAILED: sandbox returns 500 on every call; mock behind `GaianClient` until it works.
- Reflector IDR feed may not exist (fallback: USDC/USD only, no false IDR claim). FAILED: fallback in use.
- Commitment + deposit in one tx (fallback: backend registers after verifying deposit, stated openly). Fallback in use: the passkey wallet transfers USDC, the backend registers the commitment.
- Objection hold is enforced by our backend before it submits approvals; a steward could still submit a signed approval directly to Stellar. Acknowledge in pitch.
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
