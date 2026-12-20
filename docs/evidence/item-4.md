# Item 4 evidence: donate from another chain (Circle CCTP V2)

Branch `full-orbit-4-cctp`. Spike: `spikes/10-cctp/` (verdict in `docs/SPIKES.md`, "10 CCTP"). Contract ids, domains and
the hookData layout are read back on chain in `spikes/10-cctp/result.txt`.

## Fixed references (read on chain, not ours)

| What | Id | Proves |
|---|---|---|
| CctpForwarder (Stellar testnet) | [`CA66Q2WF…4VSZ`](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) | The contract our relay calls (`mint_and_forward`). |
| TokenMessengerMinter / MessageTransmitter | `CDNG7HXA…RTHP` / `CBJ6MTCK…VVJY` | Stellar is CCTP domain 27; Base Sepolia's `remoteTokenMessengers(27)` points here. |
| TokenMessengerV2 (Base Sepolia) | [`0x8FE6…2DAA`](https://sepolia.basescan.org/address/0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA) | Where the donor's burn goes. |
| A third party's Stellar-bound mint | [`f8229654…`](https://stellar.expert/explorer/testnet/tx/f8229654ba0be4224c844e86971051a893fb37a9d558e6bf1e33ae8637c9a11b) | Real message we decoded to confirm the layout (also the unit test fixture). Not ours. |

## Our transactions

**Placeholders: not produced yet.** No funded EVM key was available when this was written, and Iris is unreachable from
the owner's network. Nothing below is filled in until it has really happened.

| Step | Tx | Proves |
|---|---|---|
| EVM burn (Base Sepolia, `depositForBurnWithHook`) | `TODO_BURN_TX` (`https://sepolia.basescan.org/tx/TODO_BURN_TX`) | USDC burned with mintRecipient = destinationCaller = forwarder and the donor's Stellar wallet in hookData. |
| Stellar mint (`mint_and_forward`, paid by the release signer) | `TODO_MINT_TX` (`https://stellar.expert/explorer/testnet/tx/TODO_MINT_TX`) | Circle's attested message minted USDC on Stellar into the donor's own wallet; the donor paid no XLM. |
| Donation that gives it (normal donate step) | `TODO_DONATION_TX` (after item 2 lands) | The minted USDC went into the program through the normal donate step, with its anonymous commitment. |

### How to produce them

1. Fund `0xA32a3F3F29f8B37e2329E9c0F786BB34C74660d7` (key `CCTP_SPIKE_EVM_PRIVATE_KEY` in the owner's
   `apps/web/.env.local`) with Base Sepolia ETH and at least 1 USDC from https://faucet.circle.com.
2. From a network that can reach `iris-api-sandbox.circle.com`: `node spikes/10-cctp/run.mjs`. It burns, polls Iris,
   mints on Stellar and checks the recipient's balance, printing both tx hashes.
   If only the burn can run locally, rerun later elsewhere with `CCTP_SPIKE_BURN_TX=0x… node spikes/10-cctp/run.mjs`.
3. Or through the app (deployed preview): program page, Donate, "Give from another chain", connect MetaMask on Base
   Sepolia, "Bring … USDC to Stellar", then give it. The receipt (`/lookup?code=IJ-…`) lists the burn and the mint.
4. API check of an existing burn: `E2E_CCTP=1 E2E_CCTP_BURN_TX=0x… E2E_CCTP_RECIPIENT=G… pnpm --filter web e2e cctp`.
