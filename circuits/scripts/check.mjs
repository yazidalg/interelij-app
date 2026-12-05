// Sanity check that snarkjs and circomlib resolve. Replaced by real proof tests on Dec 10.
import * as snarkjs from "snarkjs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require.resolve("circomlib/circuits/poseidon.circom");
if (typeof snarkjs.groth16?.fullProve !== "function") throw new Error("snarkjs groth16 missing");
console.log("circuits: snarkjs and circomlib OK");
