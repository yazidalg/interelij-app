---
description: The pieces of intereliJ, who holds what, and one stage end to end.
icon: diagram-project
---

# Architecture

intereliJ is one Next.js app (pages and API route handlers), one Soroban contract of our own, a Circom circuit, and a Supabase database. Everything that matters for trust happens on Stellar.

## The big picture

```mermaid
flowchart LR
  Donor[Donor<br/>passkey wallet] -- USDC --> Escrow[Trustless Work<br/>escrow]
  Donor -- anonymous objection --> Registry[Registry contract<br/>ZK verifier]
  Stewards[3 stewards<br/>Freighter] -- 2 of 3 signatures --> Approver[Approver account<br/>multisig]
  Approver -- approves stage --> Escrow
  Registry -. holds stage if a third object .-> Approver
  Escrow -- release --> Payout[Payout account]
  Payout -- USDC, rate checked on Reflector --> Gaian[Gaian]
  Gaian -- rupiah --> Vendor[Vendor QR]
```

Read it left to right: donors fund the **escrow**, stewards approve through the **approver account**, donors can block a stage through the **registry**, and only an approved stage flows to the **vendor**.

{% hint style="info" %}
**Words used on this page:** an *escrow* holds money until a condition is met; a *multisig* account needs several signatures; a *nullifier* is a one-time tag that stops the same donor objecting twice without revealing who they are; *XDR* is Stellar's transaction format; *TW* is Trustless Work. More in the [Glossary](../project/glossary.md).
{% endhint %}

<details>

<summary>Detailed component diagram (every route and contract)</summary>

```mermaid
flowchart LR
  subgraph Browser
    D[Donor app<br/>passkey wallet]
    ZK[snarkjs<br/>Groth16 prover]
    S[Steward board<br/>Freighter]
  end
  subgraph Server[Next.js route handlers]
    RL[Fee relay]
    AU[SEP-10 style sign-in]
    AP[Approval collector<br/>2 of 3 signatures]
    RG[Commitment registrar<br/>objection relay]
    RE[Release + payout<br/>rate guard]
    DB[(Supabase<br/>Postgres + Storage)]
  end
  subgraph Stellar[Stellar testnet]
    ESC[Trustless Work<br/>multi-release escrow]
    MS[Approver account<br/>3 stewards, threshold 2]
    REG[Registry contract<br/>Merkle tree, nullifiers, Groth16]
    REF[Reflector<br/>USDC/USD]
    PAY[Payout account]
  end
  GA[Gaian payout<br/>labelled mock]

  D -- USDC donation --> RL --> ESC
  D -- commitment --> RG -- register after deposit check --> REG
  ZK -- objection proof --> RG -- submit_objection --> REG
  S -- sign in --> AU
  S -- signed approval XDR --> AP -- submit --> MS -- approves milestone --> ESC
  RE -- release --> ESC -- USDC --> PAY
  RE -- read --> REF
  PAY -- USDC --> GA -- rupiah to vendor QR --> V[Vendor]
  AP & RG & RE --- DB
```

</details>

## Who holds what

| Piece | Holds | Can it move donor money? |
| --- | --- | --- |
| Donor's passkey wallet | The donor's USDC until they give | Only the donor |
| Trustless Work escrow | All donated USDC, per stage | Only after the approver account approves a stage |
| Approver account | Nothing; it is the escrow's approver | Needs 2 of the 3 stewards' signatures |
| Release signer (our server) | A key that can trigger a release | Only for a stage that is already approved, and only to the payout account |
| Payout account (our server) | USDC between release and rupiah payout | Yes, which is why the payout is checked against the order and the rate guard |
| Registry contract | Commitments, Merkle roots, nullifiers, objection counts | No money at all |
| Supabase | Program and stage records, invoices, reports | No; it mirrors what is on chain |

{% hint style="warning" %}
**Where trust still sits with our server:** the release signer and the payout account. Neither can approve a stage, but the payout account holds USDC between release and payout. See [Limitations](../limitations.md).
{% endhint %}

## One stage, end to end

```mermaid
sequenceDiagram
  autonumber
  participant St as Steward 1
  participant St2 as Steward 2
  participant App as intereliJ server
  participant Reg as Registry contract
  participant Esc as Escrow
  participant Ms as Approver account
  participant Pay as Payout account
  St->>App: Request stage with invoice
  App->>Reg: Open objection window
  App->>Esc: Record invoice hash on the stage
  Note over Reg: Donors may submit objections
  St->>App: Signed approval (1 of 2)
  St2->>App: Signature 2 of 2
  App->>Reg: Is the stage held? (refuse if so)
  App->>Ms: Submit approval with 2 signatures
  Ms->>Esc: Approve stage
  App->>Reg: Close objection window
  App->>Esc: Release stage
  Esc->>Pay: USDC (less 0.3% Trustless Work fee)
  App->>App: Reflector USDC/USD check
  Pay->>Pay: Pay the order (rupiah to vendor QR)
  St->>App: Post report (receipt + photos)
```

## Code layout

| Path | What |
| --- | --- |
| `apps/web` | Next.js 16 app (App Router, TypeScript, Tailwind, shadcn/ui) and API routes |
| `apps/web/src/lib/server` | Clients for Stellar, Trustless Work, the registry, Reflector and Gaian; the store; auth |
| `apps/web/supabase/migrations` | Postgres schema, invoices bucket, stage reports |
| `apps/web/public/zk` | Circuit wasm, proving key, verification key, snarkjs browser bundle |
| `contracts/contracts/registry` | Soroban registry: Poseidon Merkle tree, nullifiers, Groth16 verifier |
| `circuits` | Circom objection circuit and its Groth16 setup |
| `dashboard` | The team's original UI prototype; its styles are generated into the app |
