// Deploys a registry (version 3, with donate) on testnet. The admin is the backend release signer, read from
// apps/web/.env.local (RELEASE_SIGNER_SECRET); only its public key is used. Any funded key pays the deploy.
// Prereq: pnpm contracts:build. Usage: node spikes/08-atomic-donation/deploy-registry.mjs [source-alias]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadEnv } from "./env.mjs";

const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { Keypair } = require("@stellar/stellar-sdk");

const root = fileURLToPath(new URL("../../", import.meta.url));
const env = loadEnv();
const admin = Keypair.fromSecret(env.RELEASE_SIGNER_SECRET).publicKey();
const source = process.argv[2] ?? "item2";

// Verification key encoded for Soroban: G1 = x||y, G2 = x.c1||x.c0||y.c1||y.c0, 32-byte big endian.
const vk = JSON.parse(readFileSync(root + "apps/web/public/zk/verification_key.json", "utf8"));
const fq = (s) => BigInt(s).toString(16).padStart(64, "0");
const g1 = (p) => fq(p[0]) + fq(p[1]);
const g2 = (p) => fq(p[0][1]) + fq(p[0][0]) + fq(p[1][1]) + fq(p[1][0]);
const vkArg = { alpha: g1(vk.vk_alpha_1), beta: g2(vk.vk_beta_2), gamma: g2(vk.vk_gamma_2), delta: g2(vk.vk_delta_2), ic: vk.IC.map(g1) };

const id = execFileSync(
  "stellar",
  [
    "contract", "deploy", "--wasm", root + "contracts/target/wasm32v1-none/release/registry.wasm",
    "--source", source, "--network", "testnet", "--",
    "--admin", admin, "--vk", JSON.stringify(vkArg),
  ],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
).trim();
console.log(`registry v3 ${id}, admin ${admin}`);
