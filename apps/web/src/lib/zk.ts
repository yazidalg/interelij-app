// Shared (browser + server) ZK helpers for the objection circuit and registry contract.
import { poseidon2 } from "poseidon-lite";

/** BN254 scalar field modulus r. */
export const FIELD_P = BigInt("21888242871839275222587234524573291614570464050221857808624297500437430657281");
export const TREE_LEVELS = 10;

export const hash2 = (a: bigint, b: bigint) => poseidon2([a, b]);

/** 31 random bytes reduced mod p: always canonical, so the contract's range check never trips. */
export function randomFieldElement(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const hex = Array.from(random(31), (b) => b.toString(16).padStart(2, "0")).join("");
  return BigInt("0x" + hex) % FIELD_P;
}

export type DepositNote = { programId: string; secret: bigint; nullifier: bigint };

export const commitmentOf = (n: Pick<DepositNote, "secret" | "nullifier">) => hash2(n.secret, n.nullifier);
export const nullifierHashOf = (nullifier: bigint, stage: number) => hash2(nullifier, BigInt(stage));

// Backup string the donor saves: ijsecret-<programId>-<secret hex>-<nullifier hex>.
const NOTE_RE = /^ijsecret-([a-z0-9]{1,32})-([0-9a-f]{1,64})-([0-9a-f]{1,64})$/;

export function encodeNote(n: DepositNote): string {
  return `ijsecret-${n.programId}-${n.secret.toString(16)}-${n.nullifier.toString(16)}`;
}

export function decodeNote(s: string): DepositNote | null {
  const m = s.trim().match(NOTE_RE);
  if (!m) return null;
  const secret = BigInt("0x" + m[2]);
  const nullifier = BigInt("0x" + m[3]);
  if (secret >= FIELD_P || nullifier >= FIELD_P) return null;
  return { programId: m[1], secret, nullifier };
}

/** Empty subtree hashes, same as the contract: zeros[0] = 0, zeros[i+1] = H(zeros[i], zeros[i]). */
export const ZEROS: bigint[] = (() => {
  const z = [BigInt(0)];
  for (let i = 0; i < TREE_LEVELS; i++) z.push(hash2(z[i], z[i]));
  return z;
})();

/** Merkle path for leaf `index` in a tree whose leaves are `leaves` in insertion order. */
export function merklePath(leaves: bigint[], index: number) {
  if (index < 0 || index >= leaves.length) throw new RangeError("leaf index out of range");
  let layer = leaves.slice();
  let idx = index;
  const pathElements: bigint[] = [];
  const pathIndices: number[] = [];
  for (let l = 0; l < TREE_LEVELS; l++) {
    pathElements.push(layer[idx ^ 1] ?? ZEROS[l]);
    pathIndices.push(idx & 1);
    const next: bigint[] = [];
    for (let i = 0; i < layer.length; i += 2) next.push(hash2(layer[i], layer[i + 1] ?? ZEROS[l]));
    layer = next;
    idx >>= 1;
  }
  return { root: layer[0] ?? ZEROS[TREE_LEVELS], pathElements, pathIndices };
}

// --- Soroban encodings (BN254 points as big-endian bytes, G2 with c1 before c0) ---
const fq = (s: string | bigint) => BigInt(s).toString(16).padStart(64, "0");
export const g1Hex = (p: (string | bigint)[]) => fq(p[0]) + fq(p[1]);
export const g2Hex = (p: (string | bigint)[][]) => fq(p[0][1]) + fq(p[0][0]) + fq(p[1][1]) + fq(p[1][0]);

export type SnarkProof = { pi_a: string[]; pi_b: string[][]; pi_c: string[] };
export type EncodedProof = { a: string; b: string; c: string };
export const encodeProof = (p: SnarkProof): EncodedProof => ({ a: g1Hex(p.pi_a), b: g2Hex(p.pi_b), c: g1Hex(p.pi_c) });
