---
description: Every term in these docs, in one line each.
icon: book
---

# Glossary

| Term | Meaning |
| --- | --- |
| **Approver account** | A Stellar account with the 3 stewards as its only signers. Any 2 must sign for it to approve a stage. |
| **Commitment** | A hash of the donor's secret, stored on chain when they donate. It proves later that they gave, without saying who they are. |
| **Donor** | Anyone who gives to a program. intereliJ never stores donor names. |
| **Escrow** | A contract that holds money until a condition is met. In intereliJ, until a stage is approved. |
| **Freighter** | A Stellar wallet (browser extension or phone app) that stewards use to sign. |
| **Groth16** | The type of zero-knowledge proof intereliJ uses. Small, fast to check on chain. |
| **Merkle tree** | A structure that lets the registry hold all commitments as one root hash, so a donor can prove membership cheaply. |
| **Multisig** | An account that needs several signatures to act. |
| **Nullifier** | A one-time tag derived from the donor's secret and the stage. It stops the same donation from objecting twice, without revealing which donation it is. |
| **Objection window** | The period after a stage is requested when donors can object. |
| **Passkey** | A login that uses Face ID, a fingerprint or a device PIN instead of a password or seed phrase. |
| **Payout account** | The account that receives a released stage and pays it out to the vendor in local currency. |
| **Program** | One project of a house of worship, such as a roof renovation, with a target and stages. |
| **Receipt code** | A short code like `IJ-7K3F` that lets a donor look up their donation. |
| **Reflector** | An on-chain price oracle on Stellar. intereliJ uses its USDC/USD reading before each payout. |
| **Registry contract** | intereliJ's own Soroban contract. It stores commitments and nullifiers and verifies objection proofs. |
| **Soroban** | Stellar's smart contract platform. |
| **Stage** | One part of a program, such as "roof materials". Money is released one stage at a time. |
| **Steward** | A board member of the house of worship. Each program has 3. |
| **Stellar Expert** | A public block explorer where anyone can check a Stellar transaction. |
| **Trustless Work (TW)** | Escrow infrastructure on Stellar. intereliJ uses its multi-release escrow. |
| **USDC** | A digital dollar. Donations are held in USDC on Stellar. |
| **XDR** | Stellar's format for transactions. Stewards sign an approval XDR. |
| **Zero-knowledge proof (ZK)** | A proof that something is true (I am a donor) without revealing anything else (which donor). |
