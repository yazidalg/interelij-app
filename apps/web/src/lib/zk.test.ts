import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIELD_P, ZEROS, commitmentOf, decodeNote, encodeNote, merklePath, randomFieldElement } from "./zk";

// Values the registry contract's tests (and its testnet deployment) agree on.
const fixture = readFileSync(path.resolve(import.meta.dirname, "../../../../contracts/contracts/registry/src/test_fixture.rs"), "utf8");
const fx = (name: string) => BigInt("0x" + fixture.match(new RegExp(`pub const ${name}: &str = "(\\w+)"`))![1]);

describe("commitments and Merkle tree", () => {
  const deposits = [
    { secret: BigInt(111), nullifier: BigInt(222) },
    { secret: BigInt(333), nullifier: BigInt(444) },
    { secret: BigInt(555), nullifier: BigInt(666) },
  ];
  const leaves = deposits.map(commitmentOf);

  it("matches the contract fixture leaves (circomlib Poseidon)", () => {
    expect(leaves).toEqual([fx("LEAF0"), fx("LEAF1"), fx("LEAF2")]);
  });

  it("computes the same root as the on-chain incremental tree", () => {
    for (const i of [0, 1, 2]) expect(merklePath(leaves, i).root).toBe(fx("ROOT"));
  });

  it("builds a path that hashes back to the root", () => {
    const { root, pathElements, pathIndices } = merklePath(leaves, 2);
    let node = leaves[2];
    pathElements.forEach((sib, l) => {
      node = pathIndices[l] ? commitmentOf({ secret: sib, nullifier: node }) : commitmentOf({ secret: node, nullifier: sib });
    });
    expect(node).toBe(root);
    expect(pathElements[0]).toBe(ZEROS[0]);
  });

  it("rejects an out-of-range leaf", () => {
    expect(() => merklePath(leaves, 3)).toThrow(RangeError);
  });
});

describe("deposit notes", () => {
  it("round-trips through the backup string", () => {
    const note = { programId: "4yd2ru6a", secret: randomFieldElement(), nullifier: randomFieldElement() };
    const s = encodeNote(note);
    expect(s).toMatch(/^ijsecret-4yd2ru6a-/);
    expect(decodeNote(`  ${s}\n`)).toEqual(note);
  });

  it("rejects malformed or out-of-field notes", () => {
    expect(decodeNote("hello")).toBeNull();
    expect(decodeNote(`ijsecret-abc-${FIELD_P.toString(16)}-1`)).toBeNull();
  });

  it("random field elements are 31 bytes, so always below p", () => {
    const max = randomFieldElement((n) => new Uint8Array(n).fill(255));
    expect(max).toBe(BigInt(2) ** BigInt(248) - BigInt(1));
    expect(max < FIELD_P).toBe(true);
  });
});
