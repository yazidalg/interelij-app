// Spike 1: circomlibjs Poseidon vs Soroban host Poseidon (via soroban-poseidon) on testnet.
// Usage: node spikes/01-poseidon/run.mjs   (needs `stellar` CLI, identity "spike", alias "poseidon-spike28")
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { buildPoseidon } from "circomlibjs";

const P = 21888242871839275222587234524573291614570464050221857808624297500437430657281n; // BN254 Fr
const rand = () => BigInt("0x" + randomBytes(32).toString("hex")) % P;

const cases = [
  { name: "[1, 2]", inputs: [1n, 2n] },
  { name: "[0]", inputs: [0n] },
  { name: "[2^253]", inputs: [2n ** 253n] },
  { name: "[p-2^200]", inputs: [P - 2n ** 200n] },
  { name: "commitment Poseidon(secret, nullifier)", inputs: [rand(), rand()] },
  { name: "nullifierHash Poseidon(nullifier, stageId)", inputs: [rand(), 42n] },
  { name: "3 inputs", inputs: [rand(), rand(), rand()] },
  { name: "4 inputs", inputs: [rand(), rand(), rand(), rand()] },
];

const stellar = (fnArgs, send = false) =>
  execFileSync(
    "stellar",
    ["contract", "invoke", "--id", "poseidon-spike28", "--source", "spike", "--network", "testnet",
      ...(send ? ["--send=yes"] : []), "--", ...fnArgs],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim().replaceAll('"', "");
const invoke = (inputs) => stellar(["hash", "--inputs", JSON.stringify(inputs.map(String))]);

const poseidon = await buildPoseidon();
let ok = true;
for (const c of cases) {
  const js = poseidon.F.toString(poseidon(c.inputs));
  const chain = invoke(c.inputs);
  const match = js === chain;
  ok &&= match;
  console.log(`${match ? "MATCH" : "DIFF "} ${c.name}\n  circomlibjs: ${js}\n  soroban:     ${chain}`);
}

// Known issue: soroban-poseidon's `v < modulus` guard wrongly rejects valid inputs whose
// top 64-bit limb equals p's (roughly v >= p - 2^192) on testnet protocol 30. The raw host
// permutation is still correct there, shown via the `perm1` diagnostic (no guard).
for (const [name, v] of [["p-4", P - 4n], ["p-2^128", P - 2n ** 128n]]) {
  let guarded;
  try { guarded = invoke([v]); } catch (e) { guarded = "TRAP " + e.stderr.trim().split("\n").pop(); }
  const raw = stellar(["perm1", "--v", String(v)]);
  const js = poseidon.F.toString(poseidon([v]));
  ok &&= raw === js;
  console.log(`${raw === js ? "MATCH" : "DIFF "} [${name}] raw permutation (guarded hash: ${guarded})\n  circomlibjs: ${js}\n  soroban:     ${raw}`);
}

// One real transaction for on-chain evidence.
execFileSync(
  "stellar",
  ["contract", "invoke", "--id", "poseidon-spike28", "--source", "spike", "--network", "testnet",
    "--send=yes", "--", "hash", "--inputs", '["1","2"]'],
  { encoding: "utf8", stdio: "inherit" },
);
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
