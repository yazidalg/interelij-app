---
description: Short answers to the questions people ask first.
icon: circle-question
---

# FAQ

<details>

<summary>Is this real money?</summary>

Not yet. intereliJ runs on Stellar testnet with test USDC. The escrows, approvals and ZK proofs are real testnet transactions; the rupiah payout is a labelled mock while the payout provider's sandbox is unavailable.

</details>

<details>

<summary>Why use a blockchain at all? A database can record donations too.</summary>

A database can record what a treasurer did. It cannot stop them. On Stellar, the escrow will not release a stage unless 2 of 3 stewards sign, and anyone can check that without trusting us.

</details>

<details>

<summary>Can one steward take the money?</summary>

No. The escrow's approver is a Stellar account that needs 2 of the 3 stewards' signatures. Stellar itself rejects an approval with one signature.

</details>

<details>

<summary>Can intereliJ take the money?</summary>

Our server cannot approve a stage. It can trigger a release only for a stage that is already approved, and only to the payout account. The payout account does hold USDC briefly between release and payout, which is listed in [Limitations](../limitations.md).

</details>

<details>

<summary>If I object, will anyone know it was me?</summary>

No one learns which donation objected, including us. You are hidden among the program's donors, so the more donors a program has, the stronger that protection. With 5 donors, you are 1 in 5.

</details>

<details>

<summary>What happens if many donors object?</summary>

If objections reach a third of a program's donors, the stage is held and cannot be approved.

</details>

<details>

<summary>Do I need crypto or a wallet to donate?</summary>

No seed phrase and no fees. You create a passkey wallet with Face ID, a fingerprint or your device PIN. On testnet, a faucet button gives you test USDC.

</details>

<details>

<summary>Does the money arrive in rupiah?</summary>

Yes, at the very end. Funds are held in USDC on Stellar, and a released stage is paid in rupiah directly to the vendor's QR code, not to a steward's personal account.

</details>

<details>

<summary>Is it only for Indonesia?</summary>

Indonesia is the first market. The same model works for any Asia-Pacific corridor where the payout provider supports the local currency. See the [Roadmap](roadmap.md).

</details>

<details>

<summary>Is it audited?</summary>

No. It is a hackathon build. An audit and a multi-party trusted setup are on the [Roadmap](roadmap.md).

</details>
