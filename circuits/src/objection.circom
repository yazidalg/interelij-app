pragma circom 2.1.9;

// Placeholder. The real circuit (Dec 10) proves:
//   - knowledge of (secret, nullifier) whose Poseidon commitment is in the registry Merkle root
//   - nullifierHash = Poseidon(nullifier, stageId), so each donor objects at most once per stage
// Poseidon params must match the Soroban host function (Dec 7 spike).

include "../node_modules/circomlib/circuits/poseidon.circom";

template Placeholder() {
    signal input a;
    signal input b;
    signal output h;

    component p = Poseidon(2);
    p.inputs[0] <== a;
    p.inputs[1] <== b;
    h <== p.out;
}

component main = Placeholder();
