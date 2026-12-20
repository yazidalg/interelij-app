# 🌟 intereliJ - Giving with proof, building with trust

![intereliJ Cover](docs/gitbook/.gitbook/assets/cover.png)

[![Stellar Testnet](https://img.shields.io/badge/Stellar-Testnet-black?logo=stellar&logoColor=white)](https://stellar.org/)
[![Soroban](https://img.shields.io/badge/Soroban-Rust%20contracts-orange?logo=rust&logoColor=white)](https://developers.stellar.org/docs/build/smart-contracts/overview)
[![Groth16](https://img.shields.io/badge/ZK-Circom%20%2B%20Groth16-purple)](https://docs.circom.io/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)](https://nextjs.org/)
[![Docs](https://img.shields.io/badge/Docs-GitBook-blue?logo=gitbook&logoColor=white)](https://interleij.gitbook.io/docs)

intereliJ is a shared vault for cross-border religious community funds, built on Stellar. Diaspora donors fund a mosque, church, pura, vihara, klenteng or synagogue project into an escrow, and the money is released stage by stage, never to a single person.

Each stage is released only after 2 of 3 stewards approve. Donors can object anonymously with a zero-knowledge proof, and if a third of donors object, Stellar itself refuses the approval, even if every steward signs. Funds stay transparent on chain: every donation, invoice, objection and payout can be checked on Stellar Expert. Only which donor objected is hidden.

🌟 **Built for Stellar Hacks: Full Orbit (DoraHacks, Dec 14 to 29, 2026)**. **Testnet only.**

## 🎯 Why intereliJ?

intereliJ starts with Indonesian diaspora workers (Malaysia, Saudi Arabia, Hong Kong, Taiwan) who give to the house of worship in their home town. Their concerns, as framed in [`docs/MARKET.md`](docs/MARKET.md):

- **"I am far away."** Donors want to help build at home but cannot watch the work.
- **"I cannot see what happens to the money."** A bank transfer puts custody with one treasurer; donors have no view and no veto.
- **"I find out months later."** Bookkeeping apps and spreadsheets report after the fact. They cannot stop a payment.
- **"If I speak up, I may offend my own community."** Raising a concern openly has a social cost.

Our answer is an escrow whose rules are enforced on chain: money is held per stage, no single person can release it, any donor can stop a bad stage without revealing who they are, and everything can be checked on a public ledger.

## 📚 Complete Resources

- Live app (Stellar testnet): https://app.interelij.com
- Landing page: https://interelij.com
- Demo program: [Masjid Al-Ikhlas renovation](https://app.interelij.com/programs/rju56dze)
- Docs: [interleij.gitbook.io/docs](https://interleij.gitbook.io/docs) (source: [`docs/gitbook`](docs/gitbook/README.md))
- On-chain evidence (every contract id and tx hash): [`docs/EVIDENCE.md`](docs/EVIDENCE.md)
- Research and spikes: [`docs/SPIKES.md`](docs/SPIKES.md#full-orbit-spikes)
- Market, pilot plan and regulatory notes: [`docs/MARKET.md`](docs/MARKET.md)
- Build Your Bridge spec: [`docs/SPEC.md`](docs/SPEC.md)
- Start the demo: [`AGENTS.md`](AGENTS.md)

## 🛰️ Built during Stellar Hacks: Full Orbit

Every item below was built after Dec 14 2026 23:00 WIB, with tests and testnet references. All contract ids and tx
hashes, each with a link and what it proves: [`docs/EVIDENCE.md`](docs/EVIDENCE.md).

| # | Item | PR | On chain |
|---|---|---|---|
| 1 | **The objection hold is enforced by Stellar.** The escrow's approver is our Soroban custom account (`contracts/contracts/steward-account`): its `__check_auth` needs 2 of 3 distinct steward signatures, allows only `approve_milestone` on its own escrow, and reads the registry, refusing a held stage (`StageHeld`) or one never requested. `pnpm --filter web demo:held` reproduces it | [#12](https://github.com/yazidalg/interelij-app/pull/12) | wasm `c388e615…3007`; approval [5be01285…](https://stellar.expert/explorer/testnet/tx/5be012856344be9d3810ca25de32b65fb57de51ee3c14ca6d1a6f3123893ec83), held approval failed on the ledger [1e04e453…](https://stellar.expert/explorer/testnet/tx/1e04e453601ebdd1005a20922c2b3d454258c256ee9349c352ba32fa34907a2c) |
| 2 | **Donation and commitment in one transaction**: registry v3 `donate()` moves the USDC into the program's escrow and registers the commitment atomically, refuses less than 1 USDC, and refuses an escrow whose Trustless Work approver is no longer the program's steward account | [#17](https://github.com/yazidalg/interelij-app/pull/17) | registry v3 [`CACCFBEA…QG3VX`](https://stellar.expert/explorer/testnet/contract/CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX); Freighter-style donation [06ed0c13…](https://stellar.expert/explorer/testnet/tx/06ed0c13498ce2976d0c825bf96b714a8daada82b32d34966010fb00f98f8d6a), passkey donation [e6af444a…](https://stellar.expert/explorer/testnet/tx/e6af444a5bf65368408d2983b20ebe7890b0dec147ed4880528b93d173a2a7a8) |
| 3 | **Multi-oracle price guard**: Soroban `price-guard` reads Reflector and RedStone, needs 2 fresh sources within 1% of their median and the median within 2% of 1 USD; any other verdict pauses the payout | [#13](https://github.com/yazidalg/interelij-app/pull/13) | [`CCXA6SCA…45OP`](https://stellar.expert/explorer/testnet/contract/CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP), check [4e9f57b8…](https://stellar.expert/explorer/testnet/tx/4e9f57b848e45585a5b2aad6e7dff08f62cc8f9d164b6a4d6debad16ee7cc073) |
| 4 | **Give from another chain** with Circle CCTP V2: burn USDC on Base, Arbitrum or Ethereum Sepolia, our backend relays the mint on Stellar (domain 27) into the donor's own wallet, then the normal donate step | [#15](https://github.com/yazidalg/interelij-app/pull/15) | Live burn and mint not yet run (needs a funded EVM key; see the evidence file) |
| 5 | **Market fit and regulatory notes**: first users, pilot plan, Indonesian regulatory structure, bilingual letter of intent template ([`docs/MARKET.md`](docs/MARKET.md)) | [#16](https://github.com/yazidalg/interelij-app/pull/16) | Docs only |

**Before Full Orbit** (git tag [`build-your-bridge-final`](https://github.com/yazidalg/interelij-app/tree/build-your-bridge-final),
built for Stellar "Build Your Bridge"): the donor and steward apps, Trustless Work multi-release escrow with a classic 2-of-3
multisig approver, passkey donor wallets, the registry contract (Poseidon Merkle tree, Groth16 objection proofs,
nullifiers), the backend-only objection hold, a Reflector-only peg check and the labelled mock rupiah payout. Programs
created before Full Orbit (version 1) keep working exactly as before; new programs are version 2.

## 🌟 Features of intereliJ

![Program page](docs/gitbook/.gitbook/assets/program.png)

### Donor App (Passkey Wallet)

Giving should feel like any other app, with no seed phrase and no gas token to buy first.

- Find your home town and nearby programs, or browse every program by faith.
- Create a **passkey wallet** in one tap; fees are sponsored by our relay.
- Donate USDC straight into the program's escrow and see the rupiah estimate at the live market rate.
- Get a **receipt code** (`IJ-7K3F`) and a secret to keep for objections.
- See every gift under **My donations**, or look up a receipt at `/lookup`.

| ![Home town search](docs/gitbook/.gitbook/assets/screens/d01-give-home.png) | ![Passkey wallet ready](docs/gitbook/.gitbook/assets/screens/d05-wallet-ready.png) | ![Receipt and secret](docs/gitbook/.gitbook/assets/screens/d07-receipt-secret.png) |
| --- | --- | --- |

---

### Stage-by-Stage Escrow with 2 of 3 Stewards

A **Trustless Work multi-release escrow** holds the funds per stage. No single steward can move money.

- A steward creates a program with a rupiah target, two stages and the "Collective trust 2 of 3" preset.
- Each stage is requested with an invoice; its link and hash are recorded on the escrow milestone.
- 2 of 3 stewards approve in **Freighter** (the extension on a computer, or the Freighter app over WalletConnect on a phone).
- Stellar rejects one signature alone.
- The next stage can only be requested after a steward posts receipts and photos of the work.

| ![Request a stage](docs/gitbook/.gitbook/assets/screens/s07-request-stage.png) | ![Approval confirmation](docs/gitbook/.gitbook/assets/screens/s10-approve-confirm.png) |
| --- | --- |

---

### Anonymous Objections (Zero-Knowledge)

Donors can stop a bad stage without exposing themselves to their own community.

- The browser proves "I am one of this program's donors" with a **Groth16 proof**, without saying which one.
- A per-stage **nullifier** stops a second objection from the same donation.
- Proofs are verified on chain by our Soroban registry, using the BN254 and Poseidon host functions.

| ![Objection form](docs/gitbook/.gitbook/assets/screens/d09-objection-form.png) | ![Objection verified](docs/gitbook/.gitbook/assets/screens/d10-objection-verified.png) | ![Second objection refused](docs/gitbook/.gitbook/assets/screens/d11-objection-blocked.png) |
| --- | --- | --- |

---

### On-Chain Objection Hold (Custom Account)

When objections reach one third of donors, the stage is **held by Stellar itself**, not by our backend.

- The escrow's approver is our Soroban custom account, `steward-account`.
- Its `__check_auth` needs 2 of 3 distinct steward signatures and allows only `approve_milestone` on its own escrow.
- It reads the registry and refuses a held stage (`StageHeld`), even when every steward signs.

---

### Atomic Donation and Commitment

Registry v3 `donate()` moves the USDC into the program's escrow **and** registers the donor's Poseidon commitment in one transaction, so a deposit and its right to object can never drift apart.

- Refuses donations under 1 USDC.
- Reads the escrow's approver on every donation and refuses if it is no longer the program's steward account, so no new money reaches an escrow whose approver was swapped.

---

### Multi-Oracle Price Guard

Before every payout, the Soroban `price-guard` checks USDC/USD on chain.

- Reads **Reflector** and **RedStone**; needs 2 fresh sources within 1% of their median.
- The median must be within 2% of 1 USD, or the payout pauses.
- Each reading is stored with the payout and shown per source.

---

### Cross-Chain Giving (Circle CCTP V2)

Donors who hold USDC on an EVM testnet can still give.

- Burn USDC on Base, Arbitrum or Ethereum Sepolia.
- Our backend relays `mint_and_forward` on Stellar (CCTP domain 27) into the donor's own wallet and pays the fee.
- The donor then gives through the normal donate step.

---

### Public Verification

Anyone can check the money, not just donors.

- Every program page shows the escrow balance, stages, invoices, reports, objections and payouts.
- "Verify on Stellar" links the escrow, approver, payout account and every donation transaction on Stellar Expert.
- `/dashboard` shows totals across all programs.

| ![Public dashboard](docs/gitbook/.gitbook/assets/screens/p01-dashboard.png) | ![Verify on Stellar](docs/gitbook/.gitbook/assets/screens/p03-verify-links.png) |
| --- | --- |

---

## 🔐 How intereliJ Works (White-Box View)

1. **Steward creates a program**: a house of worship (mosque, church, pura, vihara, klenteng, synagogue), a rupiah target and two stages, with the "Collective trust 2 of 3" preset. The rupiah target turns into USDC at the live market rate. One steward account serves one house of worship. The backend deploys the program's steward account, a Soroban custom account holding the three stewards' keys (threshold 2), then a Trustless Work multi-release escrow with that account as approver and the payout account as receiver, and binds the escrow to the account. (Version 1 programs, from before Full Orbit, use a classic multisig account instead.)
2. **Donor gives** with a passkey wallet (no seed phrase, fees sponsored). The browser makes a secret and its Poseidon commitment, and the donor's one transaction calls our registry's `donate()`, which moves the USDC straight into the escrow and adds the commitment in the same step. (Version 1 programs: a plain USDC transfer, then the backend registers the commitment after checking the deposit.) The donor gets a receipt code (`IJ-7K3F`) and saves the secret.
3. **Steward requests a stage** with an invoice. This opens the objection window on chain and records the invoice link and hash on the escrow milestone.
4. **Donor objects anonymously**: the browser proves "I am one of this program's donors" with a Groth16 proof, without saying which. A per-stage nullifier stops a second objection from the same donation. If objections reach one third of donors, the stage is held: the stewards' account on Stellar refuses to approve it.
5. **2 of 3 stewards approve** in Freighter (the browser extension on a computer, the Freighter app over WalletConnect on a phone) after a confirmation screen: each signs the steward account's authorization for this stage. Stellar itself rejects one signature alone, and rejects any signatures for a held stage.
6. **Release and payout**: the backend releases the stage to the payout account, runs the price guard (Reflector and RedStone must both be fresh and agree, and USDC must be within 2% of 1 USD, or the payout pauses), and pays out rupiah (currently a labelled mock, see Limitations).
7. **Steward reports**: after the release, a steward posts the paid receipt(s) and photos of the work. The next stage can only be requested once this report is in.
8. **Anyone verifies**: the program page shows escrow balance, stages, invoices, objections, payouts and Stellar Expert links. Donors look up their receipt at `/lookup` or see it under My donations in the donor app.

#### What Stellar Enforces

| Rule | Enforced by |
| --- | --- |
| Money is held, not sent to a person | Trustless Work escrow, released per stage |
| No single person can release | Steward custom account: 2 of 3 ed25519 signatures in `__check_auth` |
| Donors can stop a bad stage | Registry objection count, read by the steward account (`StageHeld`) |
| An objection comes from a real donor | Groth16 proof against the registry's Poseidon Merkle root |
| One objection per donation per stage | Nullifiers stored in the registry |
| A deposit always carries its commitment | Registry v3 `donate()`, one transaction |
| No payout on a broken peg | `price-guard` over Reflector and RedStone |

What it does not do: it does not prove a roof was really built (stewards post receipts and photos for people to judge), and it does not hide where money goes.

---

## 🏗️ Architecture Overview

Funds never pass through our server: donors pay the escrow directly, Stellar enforces the 2 of 3 approval and the objection hold, and our backend only holds the release signer (fee source and escrow platform role) and the payout account key. The registry contract proves that an objection comes from a real donor without saying which one.

### 🔹 System Architecture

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
    RE[Release + payout<br/>price guard]
    CR[CCTP relay]
    DB[(Supabase<br/>Postgres + Storage)]
  end
  subgraph Stellar[Stellar testnet]
    ESC[Trustless Work<br/>multi-release escrow]
    MS[Steward account<br/>custom account, 2 of 3,<br/>checks the hold]
    REG[Registry contract<br/>Merkle tree, nullifiers, Groth16]
    PG[Price guard<br/>Reflector + RedStone]
    CC[CCTP forwarder<br/>domain 27]
    PAY[Payout account]
  end
  GA[Gaian payout<br/>labelled mock]

  D -- "donate(): USDC + commitment, one tx" --> RL --> REG -- transfer --> ESC
  ZK -- objection proof --> RG -- submit_objection --> REG
  S -- sign in --> AU
  S -- auth entry signatures --> AP -- submit --> ESC -- require_auth --> MS -- is_held? --> REG
  RE -- release --> ESC -- USDC --> PAY
  RE -- check --> PG
  EVM[Base / Arbitrum / Ethereum Sepolia<br/>depositForBurn] -. attestation .-> CR -- mint_and_forward --> CC -- USDC --> D
  PAY -- USDC --> GA -- rupiah to vendor QR --> V[Vendor]
  AP & RG & RE --- DB
```

### 🔹 Stellar Components

| Component | Used for |
|---|---|
| **Trustless Work** multi-release escrow | Holds funds per stage; approve and release per milestone |
| **Soroban custom account** (ours, `steward-account`) | The escrow's approver for new programs: `__check_auth` needs 2 of 3 steward ed25519 signatures, allows only `approve_milestone` on its escrow, and refuses held stages by reading the registry |
| **CAP-71 address-bound auth** | Stewards sign the `WithAddress` authorization preimage with Freighter's `signAuthEntry` |
| **Classic multisig account** | The approver of version 1 programs: 3 steward signers, weight 1, threshold 2 |
| **Soroban registry contract** (ours, `CASKSNK6…CEUQ`) | Commitments in a 10-level Poseidon Merkle tree, Groth16 (BN254) verification, nullifiers, objection counts |
| **Soroban BN254 + Poseidon host functions** | Proof verification (~28M instructions) and tree hashing on chain |
| **Smart Account Kit** (passkeys) + our fee-sponsoring relay (`/api/relay`) | Donor wallets with sponsored fees. The SDF relayer proxy only allows its own demo origin, so we sponsor fees ourselves, relaying only wallet deploys and USDC transfers |
| **Freighter** via Stellar Wallets Kit | Steward sign-in (SEP-10 style challenge) and approval signatures: the extension on a computer, the Freighter app over WalletConnect on a phone |
| **Price guard** (ours, `price-guard`) over **Reflector** and **RedStone** | USDC/USD checked on chain before every payout; stored with the payout and shown per source |
| **Circle CCTP V2** (forwarder, domain 27) | Donors bring USDC from an EVM testnet; our backend relays `mint_and_forward` and pays the fee |
| **Testnet USDC** (Circle) via its Stellar Asset Contract | The donated asset |
| **Stellar Expert** | Public links for every account, contract and transaction |

### 🔹 App Map

| Route | Who | What |
|---|---|---|
| `/` | everyone | Start page: "I want to give" or "I run a house of worship" |
| `/give`, `/give/explore`, `/give/mine`, `/give/news`, `/give/profile` | donors | Home town and nearby programs, every program by faith, my receipts, news, profile kept on the device |
| `/programs/[id]` | everyone | Program page: escrow balance, stages, invoices, reports, objections, payouts, donate and object panels |
| `/board/*` | stewards | Overview, programs, approvals, donations, payouts, objections, activity, stewards |
| `/programs/new` | stewards | Create a program |
| `/dashboard` | everyone | Public totals across all programs |
| `/lookup` | donors | Find a donation by receipt code |
| `/login` | everyone | Passkey wallet for donors, Freighter for stewards |

### 🔹 Repository Layout

| Path | What |
|---|---|
| `apps/web` | Next.js 16 app (App Router, TypeScript, Tailwind, shadcn/ui) and API routes |
| `apps/web/src/lib/server` | Stellar, Trustless Work, registry, Reflector, Gaian clients; store; auth |
| `apps/web/supabase/migrations` | Postgres schema and the invoices bucket |
| `apps/web/public/zk` | Circuit wasm, proving key, verification key, snarkjs browser bundle |
| `apps/landing` | The landing page at interelij.com (static Next.js export) |
| `contracts/contracts/registry` | Soroban registry: Poseidon Merkle tree, nullifiers, Groth16 verifier |
| `contracts/contracts/steward-account` | Soroban custom account: the escrow approver that enforces the objection hold |
| `contracts/contracts/price-guard` | Soroban multi-oracle USDC/USD guard |
| `circuits` | Circom objection circuit and its Groth16 setup |
| `spikes` | Day-1 risk spikes (throwaway) |

---

## 🚀 Build and Deployment Instructions

### Prerequisites

- [ ] Node 22+ and pnpm 11 (`corepack enable`).
- [ ] A Supabase project.
- [ ] A Freighter wallet set to Testnet.
- [ ] For contracts: Rust with the `wasm32v1-none` target and the Stellar CLI.

### Setup Application

- Install and configure

  ```sh
  pnpm install
  cp apps/web/.env.example apps/web/.env.local   # fill in values (comments explain each)
  ```

- Apply the database migrations

  ```sh
  npx supabase link --project-ref <ref> --workdir apps/web
  npx supabase db push --linked --workdir apps/web
  ```

- Start the app and seed a program on testnet

  ```sh
  pnpm dev                      # http://localhost:3000
  pnpm --filter web seed        # sample program + 5 donors on testnet (writes apps/web/.data/seed.json)
  ```

### 🎬 Demo Path

1. Run the seed. Import the three steward secrets from `apps/web/.data/seed.json` into Freighter (Testnet).
2. Open the program URL the seed printed. Sign in with Freighter as steward 1 and request stage 1 with an invoice (PDF or image).
3. As a donor: on the program page, "Object anonymously", paste donor 1's secret from `seed.json`, and submit. Then try again with the same secret: it is refused. With 1 objection from 5 donors the stage is not on hold.
4. Switch Freighter to steward 2: "Review and approve", tick the box, type APPROVE, sign. Switch to steward 3 and sign. The stage is approved, released, and paid out (mock), with the USDC/USD oracle reading shown.
5. As a steward, post the stage 1 report (paid receipt and work photos). Only then can stage 2 be requested.
6. Look up a donor's receipt code at `/lookup`. To show the passkey flow, create a passkey wallet in the Donate panel, take 10 test USDC from the faucet button, and donate.

The on-chain hold, end to end on testnet with no browser: `pnpm --filter web demo:held`.

### Deploy (Vercel)

The app is its own Vercel project (`interelij-app`, domain `app.interelij.com`; `apps/web/vercel.json` sets the Next.js framework). The landing page deploys separately to the `interelij` project on `interelij.com`. From `apps/web`: `vercel link --project interelij-app`, then `sh scripts/vercel-env.sh https://app.interelij.com` (copies `.env.local` to Production and prints names only; it sets `NEXT_PUBLIC_APP_URL` and the passkey RP ID from the URL, since passkeys and steward sign-in are bound to the domain), then `vercel --prod`. Apply the Supabase migrations first (see Setup above). The build needs no database; pages read it at request time.

---

## 🧪 intereliJ Test Suite

### ✅ What Is Covered

- **Soroban contracts** (`pnpm contracts:test`): the registry (Merkle tree, nullifiers, Groth16 verification, `donate()`), the steward account (2 of 3 signatures, held and unrequested stages) and the price guard (freshness, spread, depeg).
- **Web routes and libraries** (`pnpm test`): API route handlers and the payout, approval, oracle and CCTP logic.
- **End to end** (`pnpm --filter web e2e`): Playwright builds a local e2e version and runs the whole demo path on real testnet, on desktop (1440) and iPhone (390) viewports, with a virtual passkey and a test-only steward signer. Screenshots land in `apps/web/e2e/screenshots`.

### ⚙️ Quick Start (Local Testing)

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm contracts:test && pnpm build
pnpm --filter web e2e
```

`E2E_BASE_URL=https://app.interelij.com pnpm --filter web e2e` runs the donor, objection and lookup steps against the live site. If the demo faucet runs low: `pnpm --filter web faucet:refill`.

---

## 🔥 Complex Features Implemented

- **Soroban Custom Account as Escrow Approver**: our `steward-account` implements `__check_auth` with 2 of 3 ed25519 signatures, scoped to `approve_milestone` on its own escrow, and reads the registry so an approval for a held stage fails on the ledger.
- **On-Chain Groth16 Verification**: a Circom 2 objection circuit, proved in the browser with snarkjs and verified in Soroban with the BN254 host functions (~28M instructions).
- **Poseidon Merkle Registry with Nullifiers**: donor commitments live in a 10-level Poseidon tree on chain; per-stage nullifiers allow one objection per donation.
- **Atomic Donation and Commitment**: registry v3 `donate()` moves USDC into the escrow and registers the commitment in one transaction, and checks the escrow's approver first.
- **CAP-71 Address-Bound Auth with Freighter**: stewards sign the `WithAddress` authorization preimage through `signAuthEntry`, on desktop or over WalletConnect.
- **Multi-Oracle Price Guard**: a Soroban contract that combines Reflector and RedStone with freshness, spread and depeg rules before any payout.
- **Cross-Chain Giving via Circle CCTP V2**: EVM burns relayed to `mint_and_forward` on Stellar (domain 27).
- **Passkey Wallets with Sponsored Fees**: Smart Account Kit wallets and our own fee relay, limited to wallet deploys and USDC transfers.

---

## ⚠️ Limitations (Honest List)

- **Gaian payout is mocked.** The Gaian v2 sandbox returned 500 on every call (spike 06). The mock simulates the quote and the rupiah settlement and is labelled MOCK in the UI; the USDC leg is a real testnet transfer from the payout account. Payouts go to a sandbox test QR, not a real vendor. `GAIAN_MODE=live` switches to the real client.
- **The price guard is USD only, and RedStone is slow on testnet.** No testnet oracle has IDR (spike 05). The guard needs Reflector (fresh within 15 min) and RedStone (fresh within 13 h, because its testnet USDC feed updates every 12 h) to agree; a slow drift under 1% within 13 h would go unnoticed, and a missed RedStone update pauses payouts until it recovers. The guard is checked by simulation just before the payout, not inside the payout transaction. It cannot check the rupiah rate itself; the rupiah rate is the payout provider's quote, and rupiah amounts on screen use the live market rate (CoinGecko USDC/IDR, else open.er-api USD/IDR, cached 5 minutes), labelled a market rate, with `NEXT_PUBLIC_IDR_PER_USDC` as the labelled fallback. We never present an IDR oracle rate.
- **Small anonymity set.** An objection is anonymous among the program's registered deposits only. With 5 demo donors that is 1 in 5, and fewer still if deposit timing is correlated. Each objection is per deposit, not per person: someone who donated twice can object twice.
- **Version 1 commitments are registered by the backend.** For programs from before Full Orbit, the transfer and the registry call are separate transactions, so whoever first posts a verified deposit hash attaches the commitment. Version 2 programs use the atomic `donate()`.
- **The hold is on chain for version 2 programs only.** Programs created before Full Orbit keep the classic multisig approver, where the hold is checked by our backend. Trustless Work lets the platform key (our release signer) change an escrow's roles while it holds no funds; `donate()` reads the escrow's approver on every donation and refuses if it is not the program's steward account, so no new money reaches an escrow whose approver was swapped.
- **Freighter's `signAuthEntry` with the new address-bound preimage** is tested through our e2e signer and on testnet with raw keys; the extension and the mobile app need a manual check (see `docs/SPIKES.md`, R1).
- **Cross-chain giving has not run live yet**: the code, tests and on-chain read-backs are in; the first real burn and mint wait for a funded EVM testnet key (see `docs/evidence/item-4.md`).
- **Trusted setup**: one local phase-2 contribution on top of the public PSE Perpetual Powers of Tau. Fine for testnet; a real launch needs a multi-party ceremony.
- **Freighter on phones is new.** Steward sign-in through the Freighter app over WalletConnect has not been tried on every device; if it fails, the Freighter extension on a computer works the same way.
- **Not audited.** Testnet keys only; the demo faucet hands out test USDC to anyone.

---

## 🗺️ Future Roadmap

The next steps follow the pilot plan in [`docs/MARKET.md`](docs/MARKET.md). All items are targets, not results.

### 🌱 **Pilot Phase**

| **Goal** | **Description** |
| --- | --- |
| **Agree** | Sign a letter of intent with one house of worship ([`docs/loi/TEMPLATE.md`](docs/loi/TEMPLATE.md)). |
| **Set up** | Onboard its three stewards and create one program with two stages on testnet. |
| **Invite** | Stewards share the program in their diaspora WhatsApp groups. |
| **Run and report** | Request a stage with an invoice, approve 2 of 3, post receipts and photos. |
| **Review** | Short interviews with stewards and donors: would they give and use it again? |

### 🚀 **Before Real Money**

| **Goal** | **Description** |
| --- | --- |
| **Legal review** | Answer the open questions in `docs/MARKET.md` section 9 with a lawyer (fundraising permits, crypto rules, OJK oversight). |
| **Licensed payout partner** | Replace the labelled mock with a licensed rupiah payout partner. |
| **Security** | A contract audit and a multi-party trusted setup ceremony. |
| **Live cross-chain giving** | Run the first real CCTP burn and mint on testnet. |

### 🌐 **Growth**

| **Goal** | **Description** |
| --- | --- |
| **Expand by example** | Other houses in the same town or faith join after seeing a funded, reported renovation. |
| **More corridors** | Add donor corridors beyond the first four countries. |
