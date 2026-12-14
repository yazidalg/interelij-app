# Whitepaper

**intereliJ: verifiable, collectively governed funds for houses of worship, on Stellar**

Version 1.0, December 2026. Testnet release.

## Abstract

Diaspora communities send money home to build and repair houses of worship, but they cannot see where it goes, a single treasurer usually controls it, and anonymous donors have no voice. intereliJ is a shared vault on Stellar that turns those donations into a program with stages. Donor USDC waits in an escrow and each stage is released only when 2 of 3 stewards sign, a rule the Stellar network enforces. Any donor can object to a stage anonymously with a zero-knowledge proof, and objections from a third of donors hold the stage. Every donation, approval, release and payout is public on chain, and stewards publish the paid receipt and photos of the work after each stage. Funds stay fully transparent: cryptography hides only who objected. intereliJ has no token.

## 1. Problem

Houses of worship in Indonesia and across Asia-Pacific are often funded by members who live and work abroad. The money is real and recurring, but the way it is handled has three weaknesses:

1. **No visibility.** A donor abroad sends money to a person or an account and hears little after that. Progress reports, if any, are informal.
2. **Trust in one person.** One treasurer usually holds the account. Even an honest treasurer cannot prove they are honest, and a dishonest one is hard to stop.
3. **No voice for anonymous donors.** Many donors give quietly, by custom or by faith. Giving anonymously today means giving up any say in how the money is used.

Existing tools for mosques and churches are bookkeeping: they record what the treasurer reports. None of them **enforce** how money moves. intereliJ focuses on program and project funds (a new roof, a renovation, an event), not daily cash.

## 2. Design goals

| Goal | How intereliJ meets it |
|---|---|
| No single person can move the money | Escrow approvals need 2 of 3 steward signatures, enforced by Stellar |
| Donors can check everything themselves | Every step is a Stellar transaction with a public link |
| Anonymous donors keep a voice | Zero-knowledge objections, one per donation per stage |
| Spending is proven, not claimed | Invoice hash on chain before release; paid receipt and photos after |
| Easy for people who have never used crypto | Passkey wallets (no seed phrase), sponsored fees, rupiah amounts on screen |
| Money arrives as local currency | USDC is paid out to the vendor's QR code in rupiah |

## 3. Why a blockchain, and why Stellar

A shared database run by intereliJ could show the same numbers, but donors would have to trust intereliJ instead of the treasurer. The point is to remove the need to trust any single party:

* **Enforcement, not reporting.** The 2 of 3 rule lives in a Stellar account's signer settings. intereliJ cannot release a stage without two stewards, and neither can one steward.
* **Custody without a custodian.** Donor USDC goes from the donor's wallet into an escrow contract, not into intereliJ's bank account.
* **Public by default.** Anyone can verify balances and transactions on Stellar Expert without asking for access.
* **Verifiable privacy.** The registry contract verifies each anonymous objection on chain, so the objection count cannot be made up.

Stellar fits this use case in particular: low and predictable fees for small donations, native USDC, classic multisig accounts that make "2 of 3" a network rule, passkey smart wallets for non-technical donors, Soroban host functions for BN254 pairings and Poseidon hashing that make Groth16 verification affordable, the Reflector oracle, and payout partners that connect USDC to local payment rails.

## 4. System overview

```mermaid
flowchart LR
  Donor[Donor<br/>passkey wallet] -- USDC --> Escrow[Escrow<br/>one milestone per stage]
  Donor -- commitment --> Registry[Registry contract<br/>Merkle tree, nullifiers, Groth16]
  Donor -- anonymous objection --> Registry
  Stewards[3 stewards<br/>Freighter] -- 2 of 3 signatures --> Approver[Approver account<br/>threshold 2]
  Approver -- approves milestone --> Escrow
  Escrow -- release --> Payout[Payout account]
  Oracle[Reflector<br/>USDC/USD] -. rate guard .-> Payout
  Payout -- USDC --> Provider[Payout provider] -- rupiah --> Vendor[Vendor QR]
  Stewards -- receipt and photos --> Public[Program page<br/>and dashboard]
```

A program is three on-chain objects (an approver account, an escrow and an entry in the shared registry contract) plus an off-chain record in intereliJ's database that mirrors them. See [Architecture](how-it-works/architecture.md) for the full component map.

## 5. Protocol

### 5.1 Programs

A steward creates a program for one house of worship: its faith, city and board, a target in rupiah and the stages, and the two other stewards. The rupiah target is converted to USDC at the live market rate when the program is created. One steward account serves one house of worship; a house can run several programs.

intereliJ then creates:

1. **An approver account**: a classic Stellar account whose signers are the three stewards (weight 1 each), master key weight 0, and every threshold set to 2.
2. **An escrow**: a Trustless Work multi-release escrow with one milestone per stage. Its approver is the account above; its receiver is the payout account.

### 5.2 Donations and commitments

A donor's browser creates two random values, a `secret` and a `nullifier`, and computes

```
commitment = Poseidon(secret, nullifier)
```

The donor sends USDC from their passkey wallet straight to the escrow. intereliJ checks the transfer on chain, then registers the commitment as a leaf of the program's Poseidon Merkle tree in the registry contract (10 levels, up to 1024 donations per program). The donor keeps the secret and receives a short receipt code for lookups.

### 5.3 Stage requests

When a stage is due, a steward uploads the invoice. intereliJ records its SHA-256 hash on the escrow milestone and opens the stage's objection window in the registry contract. A changed invoice file would no longer match the hash on chain.

### 5.4 Anonymous objections

To object, the donor proves in the browser, with a Groth16 proof over a Circom circuit:

* public inputs: the Merkle `root`, `stageId`, and `nullifierHash = Poseidon(nullifier, stageId)`;
* private inputs: `secret`, `nullifier` and the Merkle path to the donor's leaf.

The circuit shows that `Poseidon(secret, nullifier)` is a leaf under `root` and that `nullifierHash` comes from the same nullifier. The registry contract accepts the objection only if the window is open, the root is known, the nullifier hash is unused for that stage, and the proof verifies. Because the nullifier hash depends on the stage, a donation can object once per stage, and objections to different stages cannot be linked.

A stage is **held** when

```
objections × 3 ≥ registered donations
```

The proof is relayed by intereliJ, so the donor's wallet address is not attached to the objection.

### 5.5 Approval and release

Stewards review the invoice and sign the escrow approval transaction in Freighter, on a computer or on a phone. intereliJ collects signatures, checks they belong to the program's stewards, refuses to proceed while the stage is held, and submits once two have signed. Stellar rejects the approval if it carries fewer than two steward signatures. intereliJ's release signer then releases the milestone; the escrow can only send it to the payout account.

### 5.6 Payout and rate guard

Before paying out, intereliJ reads USDC/USD from Reflector. If a fresh reading is more than 2% from 1 USD, the payout pauses and the USDC stays in the payout account until a steward retries. Otherwise intereliJ requests a quote from the payout provider, checks the provider's transaction is paid from the payout account, signs and submits it, and follows the order until rupiah reaches the vendor's QR code. The oracle reading is stored with the payout.

### 5.7 Reporting

After a release, a steward posts the paid receipt and photos of the work. The next stage cannot be requested until this report exists. Donors see reports on the program page and in their news feed.

## 6. Trust model

Not everything in intereliJ is enforced by the chain. The table states who enforces each guarantee.

| Guarantee | Enforced by |
|---|---|
| A stage is released only with 2 of 3 steward signatures | **Stellar network** (approver account thresholds) |
| Released funds go only to the program's payout account | **Escrow contract** (fixed receiver) |
| Each objection comes from a real donation, once per stage | **Registry contract** (Groth16 proof, nullifiers) |
| Objection counts and the hold rule are public and correct | **Registry contract** |
| A held stage cannot be approved | **intereliJ server**. Stewards signing outside the app could bypass it; the objections stay public |
| Commitments match real deposits | **intereliJ server**, after checking each deposit on chain |
| Payout follows the rate guard and reaches the vendor | **intereliJ server** and the payout provider |
| Reports are posted before the next stage | **intereliJ server** |

intereliJ's server holds two keys: the release signer, which can only release milestones that stewards already approved, and the payout account, which holds released USDC briefly before payout. Moving more guarantees from the server to contracts is on the roadmap.

## 7. Privacy

* **Funds are not private.** Amounts, balances and transfers are public by design.
* **Objections are private.** An objector is hidden among all registered donations of the same program. With few donations, or donations at distinctive times, that set is small; with 5 donations it is 1 in 5.
* **Anonymity is per donation**, not per person: someone who donated twice can object twice to the same stage.
* **The secret never leaves the donor's device.** Losing it means losing the ability to object, not the donation.
* **Trusted setup.** The current Groth16 parameters use the public Perpetual Powers of Tau plus a single local phase 2 contribution. A production launch needs a multi-party ceremony.

## 8. Economics

intereliJ has **no token** and asks no one to buy one. Donations are USDC and pay out as local currency.

| Cost | Who pays |
|---|---|
| Stellar network fees for donor wallets | intereliJ, through its fee relay |
| Trustless Work escrow fee | 0.3% of each release, taken by the escrow |
| Payout provider fee | Included in the provider's quote |

Anonymity and objections are free and on by default. How intereliJ sustains itself after the hackathon (for example paid reporting tools for boards) is an open question; it will never be a fee on donor privacy.

## 9. Governance

Each program is governed by its own stewards under the "Collective trust: 2 of 3" preset, with anonymous donor objections as a check. intereliJ, the operator, does not vote on releases. Other presets (different numbers of stewards, a neutral dispute resolver) are designed but not built.

## 10. Roadmap

| Phase | Scope | Status |
|---|---|---|
| Hackathon (Dec 2026) | Testnet: escrow, 2 of 3 approval, ZK objections, rate guard, reports, donor and steward apps in English and Indonesian | Built |
| Real payouts | Live payout provider integration in Indonesia, real vendor QR codes per stage | Planned |
| Hardening | Security audit, multi-party trusted setup, objection hold enforced on chain, commitment and deposit in one transaction | Planned |
| Mainnet | Pilot with a small number of houses of worship | Planned |
| More governance | Further presets, steward notifications, dispute resolution | Planned |
| More corridors | Other Asia-Pacific markets the payout provider supports | Planned |

## 11. Risks and limitations

The current release runs on testnet only and is not audited. The rupiah payout leg is a labelled mock because the payout provider's sandbox was unavailable, while the USDC transfer is real. Reflector has no rupiah feed, so the rate guard checks USDC/USD only. The full list is in [Limitations](limitations.md).

## References

* [Stellar](https://stellar.org) and [Soroban](https://developers.stellar.org/docs/build/smart-contracts/overview) documentation
* [Trustless Work](https://www.trustlesswork.com/) escrow
* [Reflector](https://reflector.network/) oracle
* [Circom](https://docs.circom.io/) and [circomlib](https://github.com/iden3/circomlib); [snarkjs](https://github.com/iden3/snarkjs)
* J. Groth, ["On the Size of Pairing-based Non-interactive Arguments"](https://eprint.iacr.org/2016/260), EUROCRYPT 2016
* L. Grassi et al., ["Poseidon: A New Hash Function for Zero-Knowledge Proof Systems"](https://eprint.iacr.org/2019/458), USENIX Security 2021
* intereliJ source: [github.com/yazidalg/interelij-app](https://github.com/yazidalg/interelij-app)
