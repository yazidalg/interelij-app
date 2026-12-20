# Item 3: multi-oracle price guard (evidence)

Stellar testnet, Dec 20 2026 (UTC). Contract source: `contracts/contracts/price-guard`. Spike and cadence data:
`docs/SPIKES.md` section "09 Price guard", `spikes/09-price-guard/`.

## On chain

| What | Reference | What it proves |
|---|---|---|
| Price guard (used by the app) | [`CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP`](https://stellar.expert/explorer/testnet/contract/CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP) | The guard is deployed, configured with Reflector (max age 900 s) and RedStone (max age 46,800 s), min 2 fresh, max spread 100 bps, max depeg 200 bps (`config`). |
| Deploy tx | [`c42abeb6…f356`](https://stellar.expert/explorer/testnet/tx/c42abeb68852c5cd8d70cd823dab70798f8a6196d3605f6d2504c7a96b67f356) | The constructor ran with that configuration. |
| `check("USDC")` sent as a transaction | [`4e9f57b8…c073`](https://stellar.expert/explorer/testnet/tx/4e9f57b848e45585a5b2aad6e7dff08f62cc8f9d164b6a4d6debad16ee7cc073) | The contract read both live oracles on the ledger and returned `Ok`: Reflector 0.99987246685309 (41 s old), RedStone 0.99983475 (1201 s old), median 0.99985360842654. |
| Strict copy (15 min for both sources) | [`CBPQ5M3LMVKGBQR3YRFO77T22277NQ6NMEN3M56BUOY5FGVKYH467JBD`](https://stellar.expert/explorer/testnet/contract/CBPQ5M3LMVKGBQR3YRFO77T22277NQ6NMEN3M56BUOY5FGVKYH467JBD) | Same wasm, one 15 min max age. |
| Its `check("USDC")` | [`f6b5aef0…924f`](https://stellar.expert/explorer/testnet/tx/f6b5aef0d0ed67fa66ab4b967463c2945372b329c2313aada24c9231a2a7924f) | The 2-fresh rule is enforced: RedStone was 1226 s old, so 1 fresh source and verdict `TooFewFresh`. This is why the app's guard uses a per-source max age. |
| RedStone USDC write | [`bb07e9b7…ae3a`](https://stellar.expert/explorer/testnet/tx/bb07e9b7abb89f755c9fa4d8768dc1c8135ad5d5607dbb78e59e5299e81eae3a) | RedStone's 12 h heartbeat (the previous USDC write was exactly 12 h earlier, `read_price_history`). |

Rerun the read-only check at any time (needs the `stellar` CLI and any funded testnet identity):

```sh
stellar contract invoke --id CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP --source <identity> \
  --network testnet --send=no -- check --asset USDC
```

The verdict depends on the live feeds: if Reflector stops pushing for 15 minutes or RedStone misses its 12 h heartbeat
by more than an hour, it is `TooFewFresh` and payouts pause.

## In the app

- `apps/web/src/lib/server/release.ts`: before a payout, the server simulates `check("USDC")`
  (`src/lib/server/price-guard.ts`). Any verdict other than `Ok`, or a guard that cannot be read, stops the payout
  with HTTP 423 and the reason (each source's price, age and limit). The released USDC stays in the payout account and
  a steward retries.
- The result is stored with the payout (`payouts.oracle_guard`, migration
  `apps/web/supabase/migrations/20261221000003_price_guard.sql`; until it is applied the payout saves without it) and
  shown on the stage page under "Technical details": each source with its price, age and limit, the median, the
  verdict, and a link to the guard contract.

## Tests

- `contracts/contracts/price-guard/src/test.rs` (mock Reflector and RedStone contracts): all fresh and agreeing, one
  stale source dropped, only one fresh (pause), a failing or empty oracle, disagreement over 1%, exactly 1% apart,
  off peg, admin-only config, invalid asset, decimal normalisation and median.
- `apps/web/src/lib/server/price-guard.test.ts`: parsing the live result, verdicts, pause reasons, integer formatting.
- `apps/web/src/app/api/programs/[id]/stages/[stage]/release/release.test.ts`: pass, unreadable guard, off peg then
  retry, one fresh source, disagreement.
- `apps/web/src/lib/server/store-price-guard.test.ts`: the guard result is stored, and the payout still saves before
  the migration.

## Not claimed

- Pyth and Chainlink are not used: no free testnet USDC/USD on chain (Pyth needs Pro updates) and no published
  Stellar testnet USDC/USD feed id (Chainlink). Band and DIA ids from the Stellar docs are not found on testnet.
- No local currency oracle exists, so the rupiah (or other ASEAN) payout rate remains the payout provider's quote.
- The guard is read by simulation before the payout; the payout transaction itself does not call it. Another contract
  can enforce it on chain through `require_ok`, which fails with `GuardFailed` (#2).
