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

Started Dec 20 2026 on branch `full-orbit`. The Stellar Raven MCP server named in the plan was not connected in this
session, so every finding below comes from official docs, the deployed contracts' on-chain interfaces and the SDK
source, each linked. Testnet was on protocol 30 when these ran.

| # | Spike | Result | Decision |
|---|---|---|---|
| 07 | TW escrow with a custom account approver (`steward-account`) | PASS | Build item 1; approve is hand-built, not via the TW API |
| R1 | Delegated auth, OZ smart accounts, Freighter `signAuthEntry` (docs) | Done | Plain custom account; delegated auth only if used for passkey stewards |
| R2 | CCTP V2 into Stellar testnet (docs and on-chain reads) | LIVE | Item 4 can go ahead after the owner's OK |
| R3 | USDC/USD oracles on Stellar testnet (docs and on-chain reads) | 2 sources | On-chain guard is possible; RedStone freshness is the risk |

## 07 Steward account as the escrow approver (PASS)
`cd spikes/07-steward-account && stellar contract build && node run.mjs ../../apps/web/.env.local`. Output in
`result.txt`. A throwaway mock registry stands in for `window_open` / `is_held`.

- TW deploys a multi-release escrow with a C-address approver (as in spike 04) and the contract's
  `approve_milestone(milestone_index: u32, approver: Address)` calls `approver.require_auth()`, so a custom account works.
  Read from the deployed escrow's interface (soroban-sdk 26): `stellar contract info interface --id CABUIJOB…5P2D`.
- The TW API still cannot build the approve tx for a C-address (spike 04), so we build `approve_milestone` with
  stellar-sdk: fee source = release signer (G), the stewards sign the Soroban auth entry.
- Simulation now returns `ADDRESS_V2` credentials (CAP-71). Their payload is the hash of
  `HashIdPreimageSorobanAuthorizationWithAddress` (binds the account address), not the legacy preimage. stellar-sdk 17.5's
  `authorizeEntry(entry, callback, validUntil, passphrase)` builds it and accepts a custom `signatureScVal`
  (`Vec<StewardSig { public_key, signature }>`).
- `__check_auth` makes cross-contract calls to the registry. Recording simulation does not run `__check_auth`, so after
  signing we simulate again in enforcing mode; that adds the registry keys to the footprint. `assembleTransaction`
  keeps our signed auth entry.
- Two stewards: approve [a5a842ca…](https://stellar.expert/explorer/testnet/tx/a5a842ca8eb0b65cc75c9d44a68ac0d413d9fdb8d44b330845cd762aaa474c9e)
  SUCCESS; `get_escrow` shows milestone 0 approved, approver `CB255AQU…5FCC`. One signature, and the same steward twice,
  are refused in simulation.
- Held stage, simulated while not held and submitted after the hold was set: **failed on the ledger**,
  [3b6843c0…](https://stellar.expert/explorer/testnet/tx/3b6843c092357f16663e63638f38bd60adf069eb48d1ce23d9e06a9931d79d3b).
  Diagnostic events: `window_open` true, `is_held` true, "failed account authentication with error" contract code 6
  (`StageHeld`).
- RPC simulation errors only say `Error(Auth, InvalidAction)`; the account's own code is in the diagnostic events, so the
  app must read those to explain a refusal.
- TW's API reads (`get-escrow-by-contract-ids`) lagged behind chain after the hand-built approve; read `get_escrow`
  on chain instead.
- Chicken and egg: the escrow needs the account address, the account needs the escrow address. The account takes the
  escrow once via `bind_escrow` (admin auth, refused when already bound) and refuses every call until bound.

**Open risk, must be settled before the README claims the chain enforces the hold:** TW's `update_escrow(plataform_address,
escrow)` lets the platform key rewrite roles. Simulated on the spike's unfunded escrow (with milestone 0 already approved):
swapping the approver to the platform key **would succeed** (`probe-swap.mjs`). On funded escrows (spike 03's and a live
program's) the same probe was refused with `EscrowPropertiesMismatch` (#15), which does not yet prove TW blocks role
changes once funded (`EscrowHasFunds` #12 exists). Next: read TW's `update_escrow` source, and if roles stay changeable,
make the platform address a key nobody can use for updates (or a contract that refuses `update_escrow`), and show the
approver on the program page so donors can check it before giving.

## R1 Delegated auth, OpenZeppelin smart accounts, wallet signing
- "Delegated auth for smart accounts" is [CAP-71-01](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071-01.md),
  Protocol 27. Inside `__check_auth` an account can call `env.custom_account().delegate_auth(&addr)` (soroban-sdk 27+);
  the host then runs the delegate's own `__check_auth` with the delegate's signature from
  `SOROBAN_CREDENTIALS_ADDRESS_WITH_DELEGATES`. Example: [delegate-auth](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth).
  It delegates **authentication to other accounts**; it is not a policy hook, so the hold check stays in our
  `__check_auth`. Where it fits: a steward could be a passkey smart wallet (C-address) instead of a Freighter key,
  which is what spike 04 could not do. The delegate list is not in the signed payload, so the account must count and
  whitelist delegates itself. Not used yet, so not claimed anywhere.
- OpenZeppelin [`stellar-accounts`](https://docs.openzeppelin.com/stellar-contracts/accounts/authorization-flow) 0.8.0
  (soroban-sdk 28): context rules, signers and policy contracts (`enforce(...)`). Its signers sign
  `sha256(AuthDigestPreimage{...})`, not the Soroban payload Freighter signs, so it does not fit Freighter stewards.
  A hand-written `__check_auth` is smaller for 3 keys and one method.
- Freighter is now **Varial** (`@stellar/freighter-api` 6.0.2 deprecated in favour of `@stellar/varial-sdk` 7.0.0).
  [`signAuthEntry`](https://github.com/stellar/freighter/blob/master/extension/src/background/messageListener/handlers/signAuthEntry.ts)
  signs `sha256(base64-decoded preimage)` and returns the raw 64-byte signature, which is exactly our payload.
  Stellar Wallets Kit 2.8.0 exposes `signAuthEntry`; over WalletConnect it sends `stellar_signAuthEntry`.
  **Not yet tested:** that the wallet accepts the new `WithAddress` preimage (it checks the network id inside it), and
  that the Varial mobile app implements `stellar_signAuthEntry`. Needs a browser test with the extension.

## R2 Circle CCTP V2 into Stellar testnet (LIVE)
Read-only checks on testnet and Base Sepolia (`stellar contract invoke --send=no`, `eth_call`); sources
[Stellar contracts](https://developers.circle.com/cctp/references/stellar-contracts),
[EVM contracts](https://developers.circle.com/cctp/evm-smart-contracts),
[Stellar cross-chain guide](https://developers.stellar.org/docs/tokens/cross-chain-transfers).
- Stellar domain **27** (`get_local_domain`). TokenMessengerMinter `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP`,
  MessageTransmitter `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY`, CctpForwarder
  `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ`. Remote messengers registered for domains 0, 3 and 6
  (Ethereum, Arbitrum and Base Sepolia); Base Sepolia's `remoteTokenMessengers(27)` points back at the Stellar messenger.
- EVM side (all Sepolias): TokenMessengerV2 `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA`, MessageTransmitterV2
  `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275`; Base Sepolia USDC `0x036CbD53842c5426634e7929541eC2318f3dCF7e`.
- Recipient: `mintRecipient` and `destinationCaller` are the forwarder's 32-byte contract id; the real G or C recipient
  goes in `hookData` (24 zero bytes, u32 version, u32 length, strkey as UTF-8). Layout taken from Circle's Stellar
  reference via search snippets; confirm byte for byte in the item 4 spike.
- Mint: `CctpForwarder.mint_and_forward(message, attestation)` (on-chain interface), callable by anyone, so the backend
  can pay. A G recipient needs a USDC trustline. Minted token is the same testnet USDC SAC
  `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (7 decimals locally, 6 canonical).
- Attestation: `GET https://iris-api-sandbox.circle.com/v2/messages/{sourceDomain}?transactionHash=0x…`. Circle's
  Forwarding Service does not cover transfers into Stellar, so our backend submits the mint.
- `*.circle.com` failed TLS from the research network (ISP interception); call Iris from the server.

## R3 USDC/USD oracles on Stellar testnet
IDs from [oracle providers](https://developers.stellar.org/docs/data/oracles/oracle-providers), each read on chain.

| Provider | Testnet contract | USDC/USD | Model | Read |
|---|---|---|---|---|
| Reflector (CEX/DEX) | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` | yes, 0.99984, fresh | push, 5 min | SEP-40 `lastprice(Other("USDC"))`, 14 decimals |
| RedStone | `CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3` | yes, 0.99980950, written ~12 h earlier | push | `read_price_data_for_feed("USDC")`, 8 decimals |
| Pyth (Lazer) | verifier `CAYFT5JE3UQTKT4Q6ZOZK4FXVYVT6RE3MFC7STA4UB6WAEGBT65MRU52` | not verifiable | pull, paid Pyth Pro updates | `verify_update` only |
| Chainlink | proxy `CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4` | no published testnet USDC/USD id | push | `latest_round(data_id, decimals)` |

Two usable sources, so an on-chain `price-guard` is possible. Risk: RedStone's testnet feed was about 12 h old, so with
`max_age` 15 min the guard would often see one fresh source and pause. The item 3 spike measures its update cadence
before choosing `max_age`.
