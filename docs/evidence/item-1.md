# Item 1: the objection hold enforced by Stellar

Reproduce: `pnpm --filter web demo:held` (needs `apps/web/.env.local`, see the script header). Run on Dec 21 2026,
testnet (protocol 30), legacy registry `CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ`.

| What | Reference | What it proves |
|---|---|---|
| steward-account wasm | hash `c388e615fd7590422c15f7dbbaef1695166ed5b9dfc3fb7580161a18245e3007` | The code in `contracts/contracts/steward-account`, uploaded to testnet |
| Steward account (program `helda712477b`) | [CBROQ3EI…FYFSA](https://stellar.expert/explorer/testnet/contract/CBROQ3EILR73XHKCSDFQ3UMO5YZC37CYXMHF2O5PU7W4KBCYZMZFYFSA), deploy [df075d6f…](https://stellar.expert/explorer/testnet/tx/df075d6fdab5f1d5aa858fe21266b0b3623abafaf425c4c93707fa2bb768c561) | 3 stewards, threshold 2, registry and program fixed at construction |
| TW escrow with the account as approver | [CANF4D4P…GAEU](https://stellar.expert/explorer/testnet/contract/CANF4D4PYUOE64GF4BYCAD27CY5TYIZOSPRXPRFHD3XSWIAB4SUQGAEU), bind [65dc4117…](https://stellar.expert/explorer/testnet/tx/65dc4117216b0b8d55b257505b8744c1b734ada3d3292f044fa269c57b2cc141) | Trustless Work accepts a contract approver; the account only ever authorizes this escrow |
| Stage 1 approval, 2 of 3 stewards | [5be01285…](https://stellar.expert/explorer/testnet/tx/5be012856344be9d3810ca25de32b65fb57de51ee3c14ca6d1a6f3123893ec83) SUCCESS | Steward signatures on the Soroban auth entry approve a milestone; the release signer only pays the fee |
| Anonymous objection (Groth16) | [9bcb4ffe…](https://stellar.expert/explorer/testnet/tx/9bcb4ffe520cc8d5309cc3dca7c2abc37a6c9452d4129914fd769f28406a102c) | 1 of 3 donors objects: a third, so the registry reports stage 2 held |
| Stage 2 approval, already signed by 2 stewards, submitted after the hold | [1e04e453…](https://stellar.expert/explorer/testnet/tx/1e04e453601ebdd1005a20922c2b3d454258c256ee9349c352ba32fa34907a2c) **FAILED** | Stellar refuses it: `__check_auth` reads `is_held` (true) and fails with contract error #6 `StageHeld` (diagnostic events). No backend involved |

Earlier spike (mock registry): success [a5a842ca…](https://stellar.expert/explorer/testnet/tx/a5a842ca8eb0b65cc75c9d44a68ac0d413d9fdb8d44b330845cd762aaa474c9e),
held failure [3b6843c0…](https://stellar.expert/explorer/testnet/tx/3b6843c092357f16663e63638f38bd60adf069eb48d1ce23d9e06a9931d79d3b).

Tests: `pnpm contracts:test` (17 steward-account tests: 2 signatures pass, 1 fails, same steward twice fails, unknown
signer, bad signature, held, window never opened, wrong escrow, wrong function, token transfer, mixed contexts, unbound
escrow, bind once, bad config) and `approval-v2.test.ts` (10 tests of the app flow).

Trust boundary: Trustless Work lets the platform key change escrow roles only while the escrow holds no funds
(`validate_escrow_conditions`, branch `multi-release-main`). Item 2's `donate` refuses to move money into an escrow whose
approver is not the program's steward account, so no donation can reach an escrow with a swapped approver.
