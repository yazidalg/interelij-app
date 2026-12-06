// Spike 2: Circom membership proof verified by the official soroban-examples BN254 Groth16 verifier on testnet.
// Prereqs (see docs/SPIKES.md): circuit compiled + zkey in 02-groth16/build, verifier deployed as alias "groth16-bn254".
// Usage: node spikes/02-groth16/run.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildPoseidon } from "circomlibjs";
import * as snarkjs from "snarkjs";

const dir = fileURLToPath(new URL("./build/", import.meta.url));
const LEVELS = 10;
const rand31 = () => BigInt("0x" + randomBytes(31).toString("hex")); // < 2^248, always canonical

// --- Merkle tree of donor commitments (5 donors, rest zero leaves) ---
const poseidon = await buildPoseidon();
const H = (...xs) => BigInt(poseidon.F.toString(poseidon(xs)));
const donors = Array.from({ length: 5 }, () => ({ secret: rand31(), nullifier: rand31() }));
let layer = Array.from({ length: 2 ** LEVELS }, (_, i) => (i < donors.length ? H(donors[i].secret, donors[i].nullifier) : 0n));
const me = 3;
const pathElements = [], pathIndices = [];
let idx = me;
for (let l = 0; l < LEVELS; l++) {
  pathElements.push(layer[idx ^ 1]);
  pathIndices.push(idx & 1);
  const next = [];
  for (let i = 0; i < layer.length; i += 2) next.push(H(layer[i], layer[i + 1]));
  layer = next;
  idx >>= 1;
}
const root = layer[0];
const stageId = 1n;
const nullifierHash = H(donors[me].nullifier, stageId);

// --- Prove ---
const input = {
  root, nullifierHash, stageId,
  secret: donors[me].secret, nullifier: donors[me].nullifier, pathElements, pathIndices,
};
let t = performance.now();
const { proof, publicSignals } = await snarkjs.groth16.fullProve(
  JSON.parse(JSON.stringify(input, (_, v) => (typeof v === "bigint" ? v.toString() : v))),
  dir + "membership_js/membership.wasm",
  dir + "membership.zkey",
);
const proveMs = Math.round(performance.now() - t);
const vk = JSON.parse(readFileSync(dir + "verification_key.json", "utf8"));
const localOk = await snarkjs.groth16.verify(vk, publicSignals, proof);
console.log(`proof generated in ${proveMs} ms (node), local verify: ${localOk}`);
console.log("public signals [root, nullifierHash, stageId]:", publicSignals);

// --- Encode for Soroban (G1 = x||y, G2 = x.c1||x.c0||y.c1||y.c0, 32-byte BE) ---
const fq = (s) => BigInt(s).toString(16).padStart(64, "0");
const g1 = (p) => fq(p[0]) + fq(p[1]);
const g2 = (p) => fq(p[0][1]) + fq(p[0][0]) + fq(p[1][1]) + fq(p[1][0]);
const vkArg = {
  alpha: g1(vk.vk_alpha_1), beta: g2(vk.vk_beta_2), gamma: g2(vk.vk_gamma_2), delta: g2(vk.vk_delta_2),
  ic: vk.IC.map(g1),
};
const proofArg = { a: g1(proof.pi_a), b: g2(proof.pi_b), c: g1(proof.pi_c) };

const stellarArgs = (signals, extra = []) => [
  "contract", "invoke", "--id", "groth16-bn254", "--source", "spike", "--network", "testnet", ...extra, "--",
  "verify_proof", "--verification_key", JSON.stringify(vkArg), "--proof", JSON.stringify(proofArg),
  "--public_inputs", JSON.stringify(signals),
];
const run = (args) => spawnSync("stellar", args, { encoding: "utf8" });

// Negative case: tampered nullifierHash must be rejected (simulation only).
const bad = [publicSignals[0], (BigInt(publicSignals[1]) ^ 1n).toString(), publicSignals[2]];
const badRes = run(stellarArgs(bad)).stdout.trim();
console.log("tampered public input ->", badRes);

// Positive case as a real transaction.
const sent = run(stellarArgs(publicSignals, ["--send=yes"]));
const okRes = sent.stdout.trim();
const hash = sent.stderr.match(/tx\/([0-9a-f]{64})/)?.[1];
console.log("valid proof ->", okRes, "tx", hash);

const txJson = JSON.parse(execFileSync("stellar", ["tx", "fetch", "--hash", hash, "--network", "testnet", "--output", "json"], { encoding: "utf8" }));
const find = (o, k) => { if (o && typeof o === "object") { if (k in o) return o[k]; for (const v of Object.values(o)) { const r = find(v, k); if (r !== undefined) return r; } } };
const res = find(txJson, "resources");
const feeTable = execFileSync("stellar", ["tx", "fetch", "fee", "--hash", hash, "--network", "testnet"], { encoding: "utf8" });
console.log(JSON.stringify({
  txHash: hash,
  // RPC no longer reports raw cpu/mem cost; the simulated instruction budget is usage plus a small margin.
  instructionsSimulated: res.instructions,
  txMaxInstructions: 400_000_000,
  txEnvelopeBytes: Buffer.from(execFileSync("stellar", ["tx", "fetch", "--hash", hash, "--network", "testnet"], { encoding: "utf8" }).trim(), "base64").length,
  feeCharged: feeTable.match(/│ Fee Charged:\s*(\d+)/)?.[1] + " stroops",
}, null, 2));
const pass = localOk && badRes === "false" && okRes === "true" && !!hash;
console.log(pass ? "PASS" : "FAIL");
process.exit(pass ? 0 : 1);
