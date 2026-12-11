# circuits

Circom 2 + circomlib, Groth16 proofs with snarkjs (generated in the browser).

- `src/objection.circom`: proves a deposit commitment is in a program's Merkle root (10 levels) and outputs `nullifierHash = Poseidon(nullifier, stageId)`. Public inputs: `[root, nullifierHash, stageId]`.
- `pnpm --filter circuits compile`: compiles with circom2 (WASM, no binary needed), runs the Groth16 setup on the PSE Perpetual Powers of Tau (2^13) plus one local phase-2 contribution, and copies `objection.wasm`, `objection.zkey`, `verification_key.json` to `apps/web/public/zk/`. A real launch needs a multi-party phase 2.
- `pnpm --filter circuits fixture`: writes real proofs into the registry contract's test fixture.

Recompiling changes the keys: redeploy the registry with the new verification key and regenerate the fixture.
