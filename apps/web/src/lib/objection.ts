// Builds an anonymous objection proof. Runs in the browser (snarkjs browser bundle from /zk) and in tests.
import { commitmentOf, encodeProof, merklePath, nullifierHashOf, type DepositNote, type EncodedProof, type SnarkProof } from "@/lib/zk";

export type Snarkjs = {
  groth16: {
    fullProve(input: Record<string, unknown>, wasm: string, zkey: string): Promise<{ proof: SnarkProof; publicSignals: string[] }>;
  };
};

export class ObjectionInputError extends Error {}

/** Circuit input for `note` objecting to `stage`, given the program's leaves in insertion order. */
export function buildObjectionInput(note: DepositNote, leaves: bigint[], stage: number) {
  const commitment = commitmentOf(note);
  const index = leaves.indexOf(commitment);
  if (index < 0) throw new ObjectionInputError("This secret does not match a registered donation for this program.");
  const { root, pathElements, pathIndices } = merklePath(leaves, index);
  const nullifierHash = nullifierHashOf(note.nullifier, stage);
  const input = {
    root: root.toString(),
    nullifierHash: nullifierHash.toString(),
    stageId: String(stage),
    secret: note.secret.toString(),
    nullifier: note.nullifier.toString(),
    pathElements: pathElements.map(String),
    pathIndices: pathIndices.map(String),
  };
  return { input, root, nullifierHash };
}

export type ObjectionPayload = { proof: EncodedProof; root: string; nullifierHash: string };

export async function proveObjection(
  snarkjs: Snarkjs,
  note: DepositNote,
  leaves: bigint[],
  stage: number,
  files = { wasm: "/zk/objection.wasm", zkey: "/zk/objection.zkey" },
): Promise<ObjectionPayload> {
  const { input, root, nullifierHash } = buildObjectionInput(note, leaves, stage);
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, files.wasm, files.zkey);
  if (publicSignals[0] !== root.toString() || publicSignals[1] !== nullifierHash.toString()) {
    throw new Error("Proof public signals do not match the expected root and nullifier hash");
  }
  return { proof: encodeProof(proof), root: root.toString(), nullifierHash: nullifierHash.toString() };
}
