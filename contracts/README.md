# contracts

Soroban (Rust) workspace. Each contract lives in `contracts/<name>/`.

- `registry`: per program, an incremental Poseidon Merkle tree of deposit commitments (10 levels), every past root, used nullifier hashes per stage, objection counts, and Groth16 (BN254) verification of objection proofs. Testnet: `CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ`.
  - Admin (backend release signer): `register_commitment`, `set_objection_window`.
  - Anyone: `submit_objection(program, proof, root, nullifier_hash, stage)`; reused nullifiers fail with `NullifierUsed` (#5).
  - Reads: `objection_count`, `donor_count`, `root`, `is_held` (objections >= 1/3 of deposits).
  - Tests use real proofs from `circuits/scripts/fixture.mjs` (`src/test_fixture.rs`). Regenerate after changing the circuit or keys.
- `price-guard`: multi-oracle USDC/USD check. `check(asset)` reads Reflector (SEP-40) and RedStone, drops readings
  older than each source's `max_age`, needs `min_fresh` (2) fresh readings, and returns per-source readings, the
  median (14 decimals) and a verdict (`Ok`, `TooFewFresh`, `Disagree` over 1%, `OffPeg` over 2%). `require_ok` fails
  with `GuardFailed` (#2). Testnet: `CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP`
  (see `docs/evidence/item-3.md`).
- Planned: Reflector rate snapshot contract.

Deploy (the constructor takes the admin and the verification key from `apps/web/public/zk/verification_key.json`, encoded as G1 = x||y, G2 = x.c1||x.c0||y.c1||y.c0):

```sh
stellar contract deploy --wasm target/wasm32v1-none/release/registry.wasm --source release-signer --network testnet \
  -- --admin <release signer G-address> --vk '<json>'
```

```sh
cargo test                      # unit tests
stellar contract build          # wasm into target/wasm32v1-none/release/
cargo fmt --all && cargo clippy --all-targets -- -D warnings
```
