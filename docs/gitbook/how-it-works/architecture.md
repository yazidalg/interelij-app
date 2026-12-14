# Architecture

intereliJ is one Next.js app (pages and API route handlers), one Soroban contract of our own, a Circom circuit, and a Supabase database. Everything that matters for trust happens on Stellar.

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

## Who holds what

| Piece | Holds | Can it move donor money? |
|---|---|---|
| Donor's passkey wallet | The donor's USDC until they give | Only the donor |
| Trustless Work escrow | All donated USDC, per stage | Only after the approver account approves a milestone |
| Approver account | Nothing; it is the escrow's approver | Needs 2 of the 3 stewards' signatures |
| Release signer (our server) | A key that can trigger a release | Only for a milestone that is already approved, and only to the payout account |
| Payout account (our server) | USDC between release and rupiah payout | Yes, which is why the payout is checked against the order and the rate guard |
| Registry contract | Commitments, Merkle roots, nullifiers, objection counts | No money at all |
| Supabase | Program and stage records, invoices, reports | No; it mirrors what is on chain |

## Code layout

| Path | What |
|---|---|
| `apps/web` | Next.js 16 app (App Router, TypeScript, Tailwind, shadcn/ui) and API routes |
| `apps/web/src/lib/server` | Clients for Stellar, Trustless Work, the registry, Reflector and Gaian; the store; auth |
| `apps/web/supabase/migrations` | Postgres schema, invoices bucket, stage reports |
| `apps/web/public/zk` | Circuit wasm, proving key, verification key, snarkjs browser bundle |
| `contracts/contracts/registry` | Soroban registry: Poseidon Merkle tree, nullifiers, Groth16 verifier |
| `circuits` | Circom objection circuit and its Groth16 setup |
| `dashboard` | The team's original UI prototype; its styles are generated into the app |

## One stage, end to end

```mermaid
sequenceDiagram
  autonumber
  participant St as Steward 1
  participant St2 as Steward 2
  participant App as intereliJ server
  participant Reg as Registry contract
  participant Esc as TW escrow
  participant Ms as Approver account
  participant Pay as Payout account
  St->>App: Request stage with invoice
  App->>Reg: set_objection_window(open)
  App->>Esc: Record invoice hash on milestone
  Note over Reg: Donors may submit objections
  St->>App: Signed approval XDR (1 of 2)
  St2->>App: Signature 2 of 2
  App->>Reg: is_held? (refuse if held)
  App->>Ms: Submit approval with 2 signatures
  Ms->>Esc: Approve milestone
  App->>Reg: set_objection_window(closed)
  App->>Esc: Release milestone
  Esc->>Pay: USDC (less 0.3% TW fee)
  App->>App: Reflector USDC/USD check
  Pay->>Pay: Pay the payout order (rupiah to vendor QR)
  St->>App: Post report (receipt + photos)
```
