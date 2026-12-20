# Evidence: Stellar Hacks Full Orbit

Everything below was produced on Stellar testnet after Dec 14 2026 23:00 WIB. Each line links to Stellar Expert (or an
EVM explorer) and says what it proves. Per-item detail and how to reproduce: [`evidence/`](evidence/).

## Item 1: the objection hold enforced by Stellar ([detail](evidence/item-1.md))

| Reference | What it proves |
|---|---|
| steward-account wasm `c388e615fd7590422c15f7dbbaef1695166ed5b9dfc3fb7580161a18245e3007` | The custom account in `contracts/contracts/steward-account`, uploaded to testnet |
| Steward account [CBROQ3EI…FYFSA](https://stellar.expert/explorer/testnet/contract/CBROQ3EILR73XHKCSDFQ3UMO5YZC37CYXMHF2O5PU7W4KBCYZMZFYFSA) | 3 stewards, threshold 2, registry and program fixed at construction |
| TW escrow [CANF4D4P…GAEU](https://stellar.expert/explorer/testnet/contract/CANF4D4PYUOE64GF4BYCAD27CY5TYIZOSPRXPRFHD3XSWIAB4SUQGAEU), bind [65dc4117…](https://stellar.expert/explorer/testnet/tx/65dc4117216b0b8d55b257505b8744c1b734ada3d3292f044fa269c57b2cc141) | Trustless Work escrow whose approver is the contract account |
| Approval by 2 of 3 [5be01285…](https://stellar.expert/explorer/testnet/tx/5be012856344be9d3810ca25de32b65fb57de51ee3c14ca6d1a6f3123893ec83) | Steward signatures on the auth entry approve a milestone; the fee payer has no say |
| Anonymous objection [9bcb4ffe…](https://stellar.expert/explorer/testnet/tx/9bcb4ffe520cc8d5309cc3dca7c2abc37a6c9452d4129914fd769f28406a102c) | A Groth16 proof from 1 of 3 donors holds the stage |
| Held approval, **failed on the ledger** [1e04e453…](https://stellar.expert/explorer/testnet/tx/1e04e453601ebdd1005a20922c2b3d454258c256ee9349c352ba32fa34907a2c) | Two stewards signed, Stellar refused: `__check_auth` read `is_held` and failed with `StageHeld` (#6) |

## Item 2: donation and commitment in one transaction

([detail](evidence/item-2.md))

| Reference | What it proves |
|---|---|
| Registry v3 [CACCFBEA…QG3VX](https://stellar.expert/explorer/testnet/contract/CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX), deploy [8ad97e70…](https://stellar.expert/explorer/testnet/tx/8ad97e7073303793c18257ee159287da4383a8ed2c868319cca5e70cf0b640d6) | `donate` and `set_program_escrow` deployed; admin is the release signer |
| `set_program_escrow` [a02edb48…](https://stellar.expert/explorer/testnet/tx/a02edb480951766837a8a5ebacea19315cea2c69e2b54ba116e07725f1fc964d) | The program's escrow, token, approver and 1 USDC minimum are fixed once; `donate` never takes them from the caller |
| G-account (Freighter-style) donation [06ed0c13…](https://stellar.expert/explorer/testnet/tx/06ed0c13498ce2976d0c825bf96b714a8daada82b32d34966010fb00f98f8d6a) | The USDC transfer into the escrow and the `donated` event (leaf 0) in one transaction |
| Passkey wallet donation [e6af444a…](https://stellar.expert/explorer/testnet/tx/e6af444a5bf65368408d2983b20ebe7890b0dec147ed4880528b93d173a2a7a8) | Same (leaf 1), authorized by a WebAuthn signature checked on chain, fee paid by our `/api/relay` |

## Item 3: multi-oracle price guard ([detail](evidence/item-3.md))

| Reference | What it proves |
|---|---|
| Price guard [CCXA6SCA…45OP](https://stellar.expert/explorer/testnet/contract/CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP), deploy [c42abeb6…](https://stellar.expert/explorer/testnet/tx/c42abeb68852c5cd8d70cd823dab70798f8a6196d3605f6d2504c7a96b67f356) | Configured with Reflector (900 s) and RedStone (46,800 s), 2 fresh, 1% spread, 2% depeg |
| `check("USDC")` [4e9f57b8…](https://stellar.expert/explorer/testnet/tx/4e9f57b848e45585a5b2aad6e7dff08f62cc8f9d164b6a4d6debad16ee7cc073) | Read both live oracles on the ledger: `Ok`, median 0.99985360842654 |
| Strict copy [CBPQ5M3L…7JBD](https://stellar.expert/explorer/testnet/contract/CBPQ5M3LMVKGBQR3YRFO77T22277NQ6NMEN3M56BUOY5FGVKYH467JBD), check [f6b5aef0…](https://stellar.expert/explorer/testnet/tx/f6b5aef0d0ed67fa66ab4b967463c2945372b329c2313aada24c9231a2a7924f) | With 15 min for both sources the rule refuses (`TooFewFresh`): why the max age is per source |
| RedStone write [bb07e9b7…](https://stellar.expert/explorer/testnet/tx/bb07e9b7abb89f755c9fa4d8768dc1c8135ad5d5607dbb78e59e5299e81eae3a) | RedStone's testnet USDC heartbeat is 12 h |

## Item 4: give from another chain with Circle CCTP V2 ([detail](evidence/item-4.md))

| Reference | What it proves |
|---|---|
| CctpForwarder [CA66Q2WF…4VSZ](https://stellar.expert/explorer/testnet/contract/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ) (Circle's) | The contract our relay calls; Stellar is CCTP domain 27, read back on chain in `spikes/10-cctp/result.txt` |
| EVM burn | **Not produced yet**: needs a funded Base Sepolia key (steps in the detail file) |
| Stellar mint | **Not produced yet** |
| Donation of the minted USDC | **Not produced yet** |

## Item 5: market and regulatory notes

Docs only: [`MARKET.md`](MARKET.md), [`loi/TEMPLATE.md`](loi/TEMPLATE.md). Every figure, quote, partner and legal
citation is a `TODO(owner)`.
