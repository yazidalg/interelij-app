# contracts

Soroban (Rust) workspace. Each contract lives in `contracts/<name>/`.

- `registry`: donor commitments, Merkle root, nullifiers, Groth16 verify (skeleton).
- Planned: Reflector rate snapshot contract.

```sh
cargo test                      # unit tests
stellar contract build          # wasm into target/wasm32v1-none/release/
cargo fmt --all && cargo clippy --all-targets -- -D warnings
```
