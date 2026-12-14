# intereliJ

A shared vault for cross-border religious community funds, on Stellar. Diaspora donors fund a mosque, church, temple or vihara project into an escrow. Each stage is released only after 2 of 3 stewards approve, donors can object anonymously with a zero-knowledge proof, and every step can be checked on Stellar Expert.

Built for the Stellar "Build Your Bridge" hackathon. **Testnet only.** Spec: [`docs/SPEC.md`](docs/SPEC.md). Spike results: [`docs/SPIKES.md`](docs/SPIKES.md). Full documentation (GitBook source): [`docs/gitbook`](docs/gitbook/README.md).

**Live: https://interelij.com** (landing page, separate repo `interelij-landing-page`) and **https://app.interelij.com** (this app, Stellar testnet). Demo program: [Masjid Al-Ikhlas renovation](https://app.interelij.com/programs/rju56dze).

## How it works

1. **Steward creates a program**: a house of worship (mosque, church, pura, vihara, klenteng, synagogue), a rupiah target and two stages, with the "Collective trust 2 of 3" preset. The rupiah target turns into USDC at the live market rate. One steward account serves one house of worship. The backend creates a Stellar account whose only signers are the three stewards (threshold 2), and a Trustless Work multi-release escrow with that account as approver and the payout account as receiver.
2. **Donor gives** with a passkey wallet (no seed phrase, fees sponsored). USDC goes straight into the escrow. The browser makes a secret and sends only its Poseidon commitment, which the backend registers in our registry contract after checking the deposit on chain. The donor gets a receipt code (`IJ-7K3F`) and saves the secret.
3. **Steward requests a stage** with an invoice. This opens the objection window on chain and records the invoice link and hash on the escrow milestone.
4. **Donor objects anonymously**: the browser proves "I am one of this program's donors" with a Groth16 proof, without saying which. A per-stage nullifier stops a second objection from the same donation. If objections reach one third of donors, approval is blocked.
5. **2 of 3 stewards approve** in Freighter (the browser extension on a computer, the Freighter app over WalletConnect on a phone) after a confirmation screen. Stellar itself rejects one signature alone.
6. **Release and payout**: the backend releases the stage to the payout account, reads Reflector's USDC/USD (the payout pauses if a fresh reading shows USDC more than 2% off its peg), and pays out rupiah (currently a labelled mock, see Limitations).
7. **Steward reports**: after the release, a steward posts the paid receipt(s) and photos of the work. The next stage can only be requested once this report is in.
8. **Anyone verifies**: the program page shows escrow balance, stages, invoices, objections, payouts and Stellar Expert links. Donors look up their receipt at `/lookup` or see it under My donations in the donor app.

## Architecture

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

Funds never pass through our server: donors pay the escrow directly, Stellar enforces the 2 of 3 approval, and our backend only holds the release signer and the payout account key. The registry contract proves that an objection comes from a real donor without saying which one.

### App map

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

| Path | What |
|---|---|
| `apps/web` | Next.js 16 app (App Router, TypeScript, Tailwind, shadcn/ui) and API routes |
| `apps/web/src/lib/server` | Stellar, Trustless Work, registry, Reflector, Gaian clients; store; auth |
| `apps/web/supabase/migrations` | Postgres schema and the invoices bucket |
| `apps/web/public/zk` | Circuit wasm, proving key, verification key, snarkjs browser bundle |
| `contracts/contracts/registry` | Soroban registry: Poseidon Merkle tree, nullifiers, Groth16 verifier |
| `circuits` | Circom objection circuit and its Groth16 setup |
| `spikes` | Day-1 risk spikes (throwaway) |

## Stellar components

| Component | Used for |
|---|---|
| **Trustless Work** multi-release escrow | Holds funds per stage; approve and release per milestone |
| **Classic multisig account** | The escrow's approver: 3 steward signers, weight 1, threshold 2 (TW has no approvers list) |
| **Soroban registry contract** (ours, `CASKSNK6…CEUQ`) | Commitments in a 10-level Poseidon Merkle tree, Groth16 (BN254) verification, nullifiers, objection counts |
| **Soroban BN254 + Poseidon host functions** | Proof verification (~28M instructions) and tree hashing on chain |
| **Smart Account Kit** (passkeys) + our fee-sponsoring relay (`/api/relay`) | Donor wallets with sponsored fees. The SDF relayer proxy only allows its own demo origin, so we sponsor fees ourselves, relaying only wallet deploys and USDC transfers |
| **Freighter** via Stellar Wallets Kit | Steward sign-in (SEP-10 style challenge) and approval signatures: the extension on a computer, the Freighter app over WalletConnect on a phone |
| **Reflector** (CEX/DEX oracle) | USDC/USD rate guard: recorded next to every payout; a fresh reading more than 2% off the peg pauses the payout |
| **Testnet USDC** (Circle) via its Stellar Asset Contract | The donated asset |
| **Stellar Expert** | Public links for every account, contract and transaction |

## Run it

Prerequisites: Node 22+, pnpm 11 (`corepack enable`), a Supabase project, a Freighter wallet on Testnet. For contracts: Rust with `wasm32v1-none` and the Stellar CLI.

```sh
pnpm install
cp apps/web/.env.example apps/web/.env.local   # fill in values (comments explain each)
npx supabase link --project-ref <ref> --workdir apps/web && npx supabase db push --linked --workdir apps/web
pnpm dev                                      # http://localhost:3000
pnpm --filter web seed                        # sample program + 5 donors on testnet (writes apps/web/.data/seed.json)
```

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test` (web routes and libraries), `pnpm build`, `pnpm contracts:test`.

End to end (Playwright, real testnet): `pnpm --filter web e2e` builds a local e2e version and runs the whole demo path on desktop (1440) and iPhone (390) viewports, with a virtual passkey and a test-only steward signer; screenshots land in `apps/web/e2e/screenshots`. `E2E_BASE_URL=https://app.interelij.com pnpm --filter web e2e` runs the donor, objection and lookup steps against the live site. If the demo faucet runs low: `pnpm --filter web faucet:refill`.

### Demo path

1. Run the seed. Import the three steward secrets from `apps/web/.data/seed.json` into Freighter (Testnet).
2. Open the program URL the seed printed. Sign in with Freighter as steward 1 and request stage 1 with an invoice (PDF or image).
3. As a donor: on the program page, "Object anonymously", paste donor 1's secret from `seed.json`, and submit. Then try again with the same secret: it is refused. With 1 objection from 5 donors the stage is not on hold.
4. Switch Freighter to steward 2: "Review and approve", tick the box, type APPROVE, sign. Switch to steward 3 and sign. The stage is approved, released, and paid out (mock), with the USDC/USD oracle reading shown.
5. As a steward, post the stage 1 report (paid receipt and work photos). Only then can stage 2 be requested.
6. Look up a donor's receipt code at `/lookup`. To show the passkey flow, create a passkey wallet in the Donate panel, take 10 test USDC from the faucet button, and donate.

### Deploy (Vercel)

The app is its own Vercel project (`interelij-app`, domain `app.interelij.com`; `apps/web/vercel.json` sets the Next.js framework). The landing page deploys separately to the `interelij` project on `interelij.com`. From `apps/web`: `vercel link --project interelij-app`, then `sh scripts/vercel-env.sh https://app.interelij.com` (copies `.env.local` to Production and prints names only; it sets `NEXT_PUBLIC_APP_URL` and the passkey RP ID from the URL, since passkeys and steward sign-in are bound to the domain), then `vercel --prod`. Apply the Supabase migrations first: `npx supabase link --project-ref <ref> --workdir apps/web` and `npx supabase db push --linked --workdir apps/web`. The build needs no database; pages read it at request time.

## Limitations (honest list)

- **Gaian payout is mocked.** The Gaian v2 sandbox returned 500 on every call (spike 06). The mock simulates the quote and the rupiah settlement and is labelled MOCK in the UI; the USDC leg is a real testnet transfer from the payout account. Payouts go to a sandbox test QR, not a real vendor. `GAIAN_MODE=live` switches to the real client.
- **Reflector is USD only.** Reflector's testnet FX oracle has no IDR feed (spike 05). We show Reflector's USDC/USD and use it as the rate guard: a fresh reading more than 2% from 1 USD pauses the payout until a steward retries. A stale or missing reading does not block (testnet Reflector lags) but is shown as such. The guard cannot check the rupiah rate itself; the rupiah rate is the payout provider's quote, and rupiah amounts on screen use the live market rate (CoinGecko USDC/IDR, else open.er-api USD/IDR, cached 5 minutes), labelled a market rate, with `NEXT_PUBLIC_IDR_PER_USDC` as the labelled fallback. We never present an IDR oracle rate.
- **Small anonymity set.** An objection is anonymous among the program's registered deposits only. With 5 demo donors that is 1 in 5, and fewer still if deposit timing is correlated. Each objection is per deposit, not per person: someone who donated twice can object twice.
- **Commitments are registered by the backend** after it verifies the deposit, because the passkey transfer and the registry call are separate transactions. Whoever first posts a verified deposit hash attaches the commitment.
- **The objection hold is enforced by our backend**, which refuses to collect or submit approvals for a held stage. Three stewards who sign an approval outside the app could still submit it to Stellar directly.
- **Trusted setup**: one local phase-2 contribution on top of the public PSE Perpetual Powers of Tau. Fine for testnet; a real launch needs a multi-party ceremony.
- **Freighter on phones is new.** Steward sign-in through the Freighter app over WalletConnect has not been tried on every device; if it fails, the Freighter extension on a computer works the same way.
- **Not audited.** Testnet keys only; the demo faucet hands out test USDC to anyone.
