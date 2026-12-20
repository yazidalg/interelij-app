# Item 2: atomic donation plus commitment (evidence)

Version 2 programs take donations through the registry's `donate(program, from, amount, commitment)`: the donor's
own call moves USDC into the program's Trustless Work escrow and appends the donor's Poseidon commitment in the same
transaction. Nobody else can attach a commitment to someone's deposit, and the backend no longer calls
`register_commitment` for these programs. Version 1 programs keep the old path (bare USDC transfer, then the backend
registers the commitment).

All on Stellar testnet. Every hash below opens on Stellar Expert.

## Contract

| What | Id or hash | What it proves |
| --- | --- | --- |
| Registry v3 (`version()` = 3) | [`CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX`](https://stellar.expert/explorer/testnet/contract/CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX) | The deployed contract with `donate` and `set_program_escrow`; admin is the backend release signer `GCFSBXX6OV7FJHJCFSTS6AXBH7X54ATCDFCDJFWQWDWETQAJCN36GAN2`, same as the legacy registry. |
| Deploy tx | [`8ad97e70...b640d6`](https://stellar.expert/explorer/testnet/tx/8ad97e7073303793c18257ee159287da4383a8ed2c868319cca5e70cf0b640d6) | Built from `contracts/contracts/registry` with the circuit's verification key (`spikes/08-atomic-donation/deploy-registry.mjs`). |

## Throwaway version 2 program `fo2mxw4uddv`

| What | Hash | What it proves |
| --- | --- | --- |
| Trustless Work escrow [`CA7U5JWQ...7GSL`](https://stellar.expert/explorer/testnet/contract/CA7U5JWQ7SOVZQ3HYN5JMHSXEGSOD6BM73R6J4GK5DI6EV2QLNFJ7GSL) | [`68235b60...8bdb5f`](https://stellar.expert/explorer/testnet/tx/68235b60279b7b48bc28f4a383bc3a42cd6923cb32a49555e1fa30346d8bdb5f) | A real TW multi-release escrow, deployed through the TW API exactly as the app does, holding testnet USDC. |
| `set_program_escrow` | [`a02edb48...fc964d`](https://stellar.expert/explorer/testnet/tx/a02edb480951766837a8a5ebacea19315cea2c69e2b54ba116e07725f1fc964d) | The admin (release signer) fixes the program's escrow, token, approver and 1 USDC minimum once; `donate` reads them from storage, never from the caller. |

## Donations

| Donor | Tx | What it proves |
| --- | --- | --- |
| G-account (Freighter-style) `GBPMK22P...OUJS` | [`06ed0c13...8f8d6a`](https://stellar.expert/explorer/testnet/tx/06ed0c13498ce2976d0c825bf96b714a8daada82b32d34966010fb00f98f8d6a) | One transaction holds the 2 USDC `transfer` into the escrow and the registry's `donated` event (leaf 0, root, amount). Built by the app's `buildDonationTx`, checked by `parseDonationTx`, verified by `verifyAtomicDonation`. |
| Passkey smart wallet `CDB3EGZZ...XWSV` | [`e6af444a...a2a7a8`](https://stellar.expert/explorer/testnet/tx/e6af444a5bf65368408d2983b20ebe7890b0dec147ed4880528b93d173a2a7a8) | Same in one transaction (leaf 1): the wallet's WebAuthn signature authorizes `donate` and the nested USDC transfer, and the app's `/api/relay` sponsor `GAU2WM2K...JEMH` paid the fee (the relay allow list now admits `donate` on registry v3). |

The passkey donation used a software WebAuthn authenticator (a P-256 key in memory,
`apps/web/scripts/atomic-donation/soft-authenticator.ts`) in place of a phone, the same idea as Chrome's virtual
authenticator in the e2e tests. The assertion it signs is a real WebAuthn assertion, checked on chain by the
WebAuthn verifier contract like any passkey. Everything else is the app's own code: Smart Account Kit with the app's
config, the browser's `buildDonateCall`, the kit's `signAndSubmit`, and the `/api/relay` route handler.

## Security checks in `donate`

- `from.require_auth()`; the donor authorizes `donate` and the nested `transfer` (Rust test
  `from_authorizes_donate_and_the_nested_transfer`).
- Escrow, token, approver and minimum come from `set_program_escrow` (admin, once). Unknown program, below minimum
  (default 1 USDC = 10_000_000 stroops) and a duplicate commitment all fail, and a failure after the transfer rolls
  the transfer back (balances unchanged in the tests).
- Trustless Work lets the platform change an empty escrow's roles. `donate` reads the escrow's `get_escrow()`
  through the deployed TW wasm (imported with `contractimport!`, `contracts/contracts/registry/tw_escrow.wasm`) and
  refuses with `ApproverChanged` (#12) if its approver is not the one set for the program, or `TokenMismatch` (#13)
  if its trustline is another token. Tested against the real TW wasm, including an `update_escrow` role swap.

## Reproduce

```sh
export PATH=/opt/homebrew/opt/rustup/bin:$PATH
pnpm contracts:test                     # registry tests, including src/test_donate.rs
cd apps/web
npx vitest run --config scripts/atomic-donation/vitest.config.ts   # needs apps/web/.env.local; sends testnet txs
```

The evidence run writes `spikes/08-atomic-donation/program.json` (delete it to create a new program) and
`spikes/08-atomic-donation/evidence.json`.
