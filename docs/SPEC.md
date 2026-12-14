# intereliJ: Hackathon Spec (v1.1, Dec 14 2026)

Canonical, editable version: https://claude.ai/artifact/WATyCwhik2NtwtYdvhGsEh (Claude Doc). This file is a copy for build threads; if they differ, the Doc wins.

v1.2 (Dec 15): donors can also give from Freighter, fund their wallet by address/QR or a local-currency top-up (mock), and programs can be in any of the 10 ASEAN countries in their own currency (payout mocked outside Gaian's markets).

v1.1: updated after the day-1 spikes ([`SPIKES.md`](SPIKES.md)) and the build: multisig approver account instead of TW approvers list, Freighter for stewards (desktop extension, mobile via WalletConnect), Gaian payout mocked while the sandbox returns 500, Reflector USD only.

Stellar "Build Your Bridge" hackathon. Submissions open Dec 8, 8 PM WIB. Deadline Dec 21, 9:59 AM WIB. Code freeze Dec 17, submit Dec 20. Live demo: https://app.interelij.com (testnet); landing page https://interelij.com.

## One-liner
intereliJ is a shared vault for cross-border religious community funds across Asia-Pacific. Money from the diaspora is released to a house of worship back home only after several stewards approve each stage, donors can object anonymously with ZK proofs, and anyone can verify every step on Stellar. First market: Indonesia; the model carries over to other APAC corridors.

## Problem
- Millions of APAC migrant workers and diaspora families (Indonesia, Philippines, Vietnam, India, Malaysia and more) send money home for mosque, church, temple and vihara projects but cannot see where it goes.
- One treasurer usually controls the account, so trust rests on one person.
- Anonymous donors lose any voice in oversight.
- Existing tools (Masjidku, church cash apps) are bookkeeping, not enforcement.
Focus: program/project funds, not daily cash.

## What it does
| Role | Where |
|---|---|
| Hold funds per stage | Trustless Work multi-release escrow |
| Govern: 2 of 3 stewards approve | TW escrow `approver` = classic Stellar multisig account (3 steward signers, weight 1, master 0, thresholds 2). Stellar rejects one signature alone |
| Anonymous donor objection, one per donor per stage | Circom + Groth16, Soroban registry contract with verifier and nullifiers |
| Fair payout: USDC to local currency to vendor QR, rate checked | Gaian API behind `GaianClient` (labelled MOCK while sandbox returns 500) + Reflector USDC/USD peg guard |
| Record publicly | Stellar ledger, public dashboard, Stellar Expert links |

On chain it is USDC; local currency only at the edges. Programs carry a country and currency (all 10 ASEAN: IDR, MYR, SGD, PHP, THB, VND, BND, KHR, LAK, MMK); payouts go through Gaian where it operates and a labelled mock elsewhere. Donors top up in their own currency through an on-ramp provider interface (labelled mock on testnet; real Stellar anchors via SEP-24/SEP-38 per country later). The demo stays in IDR.

## Demo flow
1. Donors log in with a passkey (Smart Account Kit), fees sponsored via OpenZeppelin Stellar Channels, or donate from a Stellar wallet (Freighter, own XLM fee). The donate panel shows the wallet's full address and QR to fund it, the test USDC faucet and a simulated local-currency top-up. Stewards log in with Freighter (signed challenge), on laptop or phone via WalletConnect.
2. Steward creates a program: country (ASEAN), "Collective trust 2 of 3" preset, target in the local currency (live market rate, no fiat oracle), two stages. Backend creates the 2-of-3 approver account and the escrow (receiver = payout G-account).
3. Donor sends testnet USDC into the escrow; the browser makes the secret and Poseidon commitment; the backend registers the commitment after verifying the deposit (stated openly). Anonymous receipt code (IJ-7K3F) + secret backup.
4. Steward requests stage 1 with an invoice; objection window opens.
5. Donor objects with an in-browser ZK proof; the nullifier blocks a second objection (shown live). Objections from 1/3 of donors hold the stage.
6. Steward 1 signs the TW approval in Freighter, steward 2 adds a signature and submits (firm confirm screen; expired approvals are rebuilt).
7. Backend releases the stage to the payout account, checks USDC/USD on Reflector (pauses if off peg), then runs the Gaian leg: real testnet USDC transfer, rupiah settlement labelled MOCK until the sandbox works.
8. Public dashboard: funds, stages, approvers, objection count, oracle check, rupiah paid, invoices, tx links; lookup by receipt code.

## Stellar components
Stellar testnet + Soroban; Trustless Work multi-release escrow; classic multisig (approver account); Smart Account Kit (donors); Freighter + WalletConnect (stewards); ZK on Soroban (BN254 + Poseidon host functions, groth16_verifier example); Reflector; Gaian API v2 (mocked); testnet USDC; OZ Stellar Channels; Stellar Expert.
Fystack: not used (no Stellar support).

## Scope and status (Dec 14)
- Must-have, all built and passing e2e tests (desktop + phone layouts): passkey login; create program (2-of-3, two stages); donate + commitment + receipt; request stage + invoice; ZK objection with nullifier; 2-of-3 approve + release; payout leg (Gaian mocked); public dashboard + lookup.
- Should-have, built with fallbacks: Reflector rate guard (USDC/USD only); rupiah target (live market rate); objection threshold holds the stage.
- Added Dec 15 (v1.2): fund-wallet box (address, copy, QR); donate from Freighter; ASEAN countries and currencies for programs and payouts; local-currency top-up (mock, provider-shaped).
- Nice-to-have: English/Indonesian switch built (no further UI languages). Not built: other 3 presets, steward notifications, dispute resolver.
- Out of scope: mainnet, real on-ramp providers (only the mock), zakat, full KYC, private fund flows.

## Architecture
- Frontend: Next.js + TS, Tailwind, shadcn/ui, mobile first.
- Backend: Next.js route handlers; Trustless Work + Gaian APIs; release signer + payout account; steward session via Freighter signed challenge.
- Contracts (Rust/Soroban): registry (commitments, Merkle root, nullifiers, Groth16 verify).
- Circuits: Circom 2 + circomlib, snarkjs Groth16 in the browser.
- Data: Supabase Postgres + Storage. Hosting: Vercel. Tests: unit + Playwright e2e in CI.

## Spike outcomes and honest limits
- Poseidon Soroban vs circomlib: PASS. Groth16 on testnet: PASS (~31M of 400M instructions).
- TW has no approvers list: adapted to a multisig approver account.
- Passkeys cannot sign TW approvals: stewards use Freighter.
- Reflector has no IDR feed: USDC/USD only, no IDR oracle claim. Same for the other ASEAN currencies: market rates (CoinGecko, open.er-api) only.
- On-ramp is a mock on testnet (sends faucet USDC after a simulated payment). Real anchors differ per country (SEP-24/SEP-38 coverage, KYC, sending to C addresses); not integrated.
- Gaian sandbox returns 500 on every call: payout settlement mocked and labelled.
- Commitment registered by backend after verifying the deposit, not in the same tx.
- Objection hold is enforced by our backend, not by the chain.
- Anonymity set is only as large as the donor count (5 in the demo).
- ZK trusted setup was a single local contribution. Code is not audited.

## Remaining plan
- Dec 14-15: real-phone test (passkey donor, Freighter mobile steward); fix anything found.
- Dec 15-16: polish, README update for PR #1, architecture diagram, demo seed with stage reports.
- Dec 17: final deploy, CODE FREEZE.
- Dec 18-19: deck + 2 to 3 minute video. Dec 20: submit. Dec 21 morning: buffer only.
