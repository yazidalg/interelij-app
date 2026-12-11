import path from "node:path";
import { readFileSync } from "node:fs";
import * as snarkjs from "snarkjs";
import { describe, expect, it } from "vitest";
import { ObjectionInputError, buildObjectionInput, proveObjection, type Snarkjs } from "./objection";
import { commitmentOf, nullifierHashOf } from "./zk";

// Real circuit files the browser uses, from apps/web/public/zk.
const zk = (f: string) => path.resolve(import.meta.dirname, "../../public/zk", f);
const vk = JSON.parse(readFileSync(zk("verification_key.json"), "utf8"));

const notes = [111, 333, 555].map((s) => ({ programId: "prog1", secret: BigInt(s), nullifier: BigInt(s + 111) }));
const leaves = notes.map(commitmentOf);

describe("buildObjectionInput", () => {
  it("binds the nullifier hash to the stage", () => {
    const a = buildObjectionInput(notes[1], leaves, 0);
    const b = buildObjectionInput(notes[1], leaves, 1);
    expect(a.root).toBe(b.root);
    expect(a.nullifierHash).toBe(nullifierHashOf(notes[1].nullifier, 0));
    expect(a.nullifierHash).not.toBe(b.nullifierHash);
  });

  it("rejects a secret that is not a registered donation", () => {
    const stranger = { programId: "prog1", secret: BigInt(9), nullifier: BigInt(10) };
    expect(() => buildObjectionInput(stranger, leaves, 0)).toThrow(ObjectionInputError);
  });
});

describe("proveObjection (real circuit)", () => {
  it("produces a proof that verifies against the deployed verification key", async () => {
    const payload = await proveObjection(snarkjs as unknown as Snarkjs, notes[2], leaves, 1, {
      wasm: zk("objection.wasm"),
      zkey: zk("objection.zkey"),
    });
    const { input } = buildObjectionInput(notes[2], leaves, 1);
    expect(payload.root).toBe(input.root);
    expect(payload.proof.a).toMatch(/^[0-9a-f]{128}$/);
    expect(payload.proof.b).toMatch(/^[0-9a-f]{256}$/);

    // Re-prove to get snarkjs's own proof object, and check it verifies with the public signals.
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, zk("objection.wasm"), zk("objection.zkey"));
    expect(publicSignals).toEqual([input.root, input.nullifierHash, "1"]);
    expect(await snarkjs.groth16.verify(vk, publicSignals, proof)).toBe(true);
  }, 30_000);
});
