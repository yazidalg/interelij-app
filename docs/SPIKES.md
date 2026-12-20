# Day-1 spikes

Throwaway code in `spikes/`, one folder per spike, each with `run.*` and the captured `result.txt`. Time box: 45 minutes each. Fallbacks come from the risk table in [`SPEC.md`](SPEC.md).

| # | Spike | Result | Decision |
|---|---|---|---|
| 01 | Poseidon: circomlib vs Soroban host | PASS | Use Soroban host Poseidon in the registry |
| 02 | Groth16 verify on testnet | PASS | 10-level tree fits easily |
| 03 | Trustless Work multi-release, 2 of 3 approve, release | PASS (adapted) | Approver role = classic multisig account |
| 04 | Passkey signs a TW approval XDR | FAIL | Fallback: stewards use Freighter |
| 05 | Reflector IDR feed | FAIL | Fallback: USDC/USD only, no IDR oracle claim |
| 06 | Gaian sandbox USDC (Stellar) to IDR | FAIL | Fallback: sandbox test QR stated openly; mock payout leg until sandbox answers |

## 01 Poseidon (PASS)
`node spikes/01-poseidon/run.mjs`. circomlibjs and the Soroban host Poseidon (BN254) agree on 1 to 4 inputs, edge values and both protocol hashes (`commitment = Poseidon(secret, nullifier)`, `nullifierHash = Poseidon(nullifier, stageId)`). Inputs `>= p` trap in the guarded hash, so the browser must reduce secrets mod p (we use 31-byte randoms).

## 02 Groth16 on testnet (PASS)
`node spikes/02-groth16/run.mjs`. Membership circuit (10 levels, 5 donors) proves in ~0.5 s in Node; the soroban-examples BN254 verifier accepts it on testnet ([tx](https://stellar.expert/explorer/testnet/tx/319d8646b9989c9253821ccc5adbcca81348df8d9492ea246f966664b74b3107)) and rejects a tampered nullifier hash. Cost: ~30.7M of 400M instructions, 2.3 KB envelope, 13,518 stroops.

## 03 Trustless Work multi-release (PASS, adapted)
`node spikes/03-trustless-work/run.mjs`. Escrow [CABUIJOB…5P2D](https://stellar.expert/explorer/testnet/contract/CABUIJOBYP5VSEONSQEOY7VMRDZIGS2QOL4LIBNVSO5WVBEQBDUS5P2D): two milestones (2 + 3 USDC), funded with 5 testnet USDC, milestone 1 approved by 2 of 3 stewards, released to the payout account (+1.994 USDC after TW's 0.3% fee). Milestone 2 stays unapproved and funded.

What we learned:
- **The TW API has no `approvers` / `approvalsTarget`.** The dev API rejects both ("property approvers should not exist") and the `@trustless-work/escrow` 3.0.5 types have a single `approver`. The spec's "TW V2 approvers + approvalsTarget" does not exist on the API we can reach.
- **Adaptation:** the escrow's `approver` is a classic Stellar account with the 3 stewards as signers (weight 1), master key weight 0 and all thresholds 2. Stellar itself enforces 2 of 3: one steward signing the approval XDR is rejected with `tx_bad_auth`; two signatures pass. Still fully on chain and visible on Stellar Expert (account signers + thresholds).
- Consequence for the app: an approval is one TW XDR that collects 2 steward signatures before submission (first steward signs and stores it, second adds a signature and submits). The XDR has a 60 s+ timebound from TW, so the second signature may need a fresh XDR re-signed by both; we will store each steward's "approve" intent and rebuild if expired.
- API quirks: `trustline` is an object `{ symbol, address: <issuer G-address> }`, not the array the OpenAPI doc shows; `get-escrow-by-contract-ids` needs `contractIds[]=`; `milestoneIndex` is 0-based; approval does not require a status change first.
- Roles used: `serviceProvider`, `platformAddress`, `releaseSigner`, `disputeResolver` = backend release signer; milestone `receiver` = payout account; `platformFee` 0.

## 04 Passkey signs TW approval (FAIL)
`node spikes/04-passkey/probe-c-approver.mjs apps/web/.env.local <C-address>`. TW deploys an escrow with a C-address approver, but `approve-milestone` fails: `invalid version byte. expected 48, got 16`. The API uses the approver as the transaction source, so it only accepts G-addresses; a Smart Account Kit wallet is a C-address that authorizes through Soroban auth entries. Also, spike 03's multisig approver needs ed25519 G-key signers, which passkeys are not.

**Fallback (spec):** stewards sign with Freighter. Donors still log in with a passkey (Smart Account Kit, testnet account WASM `c514d35e…`, WebAuthn verifier `CC7EKIHQ…OM3F`, fees via the SDF relayer proxy on OZ Channels): donors only transfer USDC, they never sign TW XDRs.

Not tried inside the box: hand-building `approve_milestone` with a C-address auth entry. It bypasses the TW XDR builder and drops the multisig design, so it is not worth it for the demo.

## 05 Reflector IDR feed (FAIL)
`sh spikes/05-reflector/run.sh`. Reflector testnet FX oracle `CCSSOHTB…NV4W` (base USD, 14 decimals, 5 min resolution) lists EUR, GBP, CHF, CAD, MXN, ARS, BRL, THB, XAU. No IDR (also no SGD, MYR).

**Fallback (spec):** USDC/USD only. The rate guard compares Gaian's quote against a USD reference only where we can source one honestly; the dashboard does not claim an on-chain IDR oracle rate.

## 06 Gaian sandbox (FAIL)
`node spikes/06-gaian/run.mjs`. Every v2 call returns `500 Internal server error`, including the read-only exchange rate and a control request with a bogus key and no valid signature, so the error is upstream of auth, not our HMAC. `/health` reports healthy. Retried 3 times between 13:09 and 13:16 WIB on Dec 11.

Learned from the docs (ready for when the sandbox answers): Stellar is `chainId: 148`, USDC only; quote needs a KYC'd user (`userId`, `email` or `walletAddress`) and `fromAddress` = payout G-account; order returns `encodedTransaction` to sign and broadcast; then `POST /orders/{id}/verify` with the tx hash; poll `GET /orders/{id}`. `X-Request-ID` is required in practice (docs say optional). The only published sandbox QR is a VietQR sample; the script tries a self-built QRIS first, then that sample.

**Fallback (spec):** use the sandbox test QR and state it openly. Because the sandbox is down rather than missing QRIS, the payout leg sits behind a `GaianClient` interface with a clearly labelled mock until it answers. Action: ask Gaian about the sandbox 500s today and rerun the spike daily.

# Full Orbit spikes

## 09 Price guard (PASS, with per-source max age)
`sh spikes/09-price-guard/run.sh` (cadence, output in `result.txt`) and `sh spikes/09-price-guard/check.sh` (the
deployed guard, output in `check.txt`). Read-only simulations with `stellar contract invoke --send=no`, Dec 20 2026
around 17:25 UTC. Oracle ids from [oracle providers](https://developers.stellar.org/docs/data/oracles/oracle-providers).

| Source | Testnet contract | USDC/USD read | Measured cadence |
|---|---|---|---|
| Reflector CEX/DEX | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` | `lastprice(Other("USDC"))`, 14 decimals | every 300 s: 13 records in `prices(..., 12)`, no gap above 300 s, latest under 4 min old |
| RedStone adapter | `CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3` | `read_price_data_for_feed("USDC")`, 8 decimals, timestamps in ms | heartbeat 12 h: `read_price_history("USDC", 50)` holds 10 writes from Dec 19 11:34 to Dec 20 17:10 UTC; the last two gaps are 12.00 h each, earlier ones 305 s to 3.8 h |

- RedStone's adapter writes other feeds often (29 contract events between ledgers 6340000 and 6349871 alone), but USDC
  only on its heartbeat and a few extra pushes. The latest USDC write is tx
  [bb07e9b7…](https://stellar.expert/explorer/testnet/tx/bb07e9b7abb89f755c9fa4d8768dc1c8135ad5d5607dbb78e59e5299e81eae3a)
  (ledger 6352599, 17:10:51 UTC), matching `write_timestamp` 1797786651000. We could not find RedStone's testnet
  deviation threshold in its docs, so we do not rely on one.
- With one `max_age` of 15 min for both, RedStone is fresh about 2% of the time at a 12 h heartbeat (about 6% of the
  30 h window above), so "2 fresh sources" would pause almost every payout. The second deployment below shows it:
  `check` returns `TooFewFresh` with RedStone 1226 s old.
- **Decision:** the rule stays "at least 2 fresh, within 1% of the median, median within 2% of 1.00", but `max_age` is per
  source: Reflector 900 s (3 periods of 5 min), RedStone 46,800 s (the measured 12 h heartbeat plus 1 h for a late
  push). What this means, stated in the UI: a sudden move shows on Reflector within 5 minutes, and the guard pauses
  because Reflector and the older RedStone value then disagree by more than 1%. If Reflector goes stale, only one
  source is fresh and the guard pauses. A slow drift under 1% in 13 h is not caught by RedStone alone.
- Other providers, rechecked: **Pyth** testnet verifier `CAYFT5JE…MRU52` only verifies signed updates; the data feed
  needs a Pyth Pro subscription (the docs mention a 14-day trial), so no free USDC/USD on chain. **Chainlink**: the
  testnet proxy `CBUF6IAD…K6O4` serves feeds by 32-byte `data_id`, and the docs point to the price feed addresses
  page, which did not list a Stellar testnet USDC/USD id when checked (the page loads ids from an API), so none is used.
  **Band** `CBRV5ZEQ…PJJMF` and **DIA** `CAEDPEZD…5IFP4`, listed for testnet on the same Stellar page, return
  "Contract not found" on testnet today. **Reflector Stellar DEX** `CAVLP5DH…6HLP` prices assets against a Stellar SAC
  base, not USD, and does not list the USDC SAC.
- Verdict: two real sources, so the guard is on chain (`contracts/contracts/price-guard`), not a TypeScript fallback.
  Guard `CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP` (per-source max age) returns `Ok`, median
  0.99985360842654; strict copy `CBPQ5M3LMVKGBQR3YRFO77T22277NQ6NMEN3M56BUOY5FGVKYH467JBD` (15 min for both) returns
  `TooFewFresh`. Evidence: [`docs/evidence/item-3.md`](evidence/item-3.md).
