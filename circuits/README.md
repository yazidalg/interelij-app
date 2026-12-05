# circuits

Circom 2 + circomlib, Groth16 proofs with snarkjs (generated in the browser).

- `src/objection.circom`: placeholder for the objection circuit (membership + nullifier).
- `pnpm --filter circuits check`: verifies snarkjs and circomlib are installed.
- `pnpm --filter circuits compile`: needs the `circom` binary on PATH.
