pragma circom 2.1.9;

// Spike 2: donor membership + per-stage nullifier (same shape as the real objection circuit).
include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/mux1.circom";

template Membership(levels) {
    // public
    signal input root;
    signal input nullifierHash;
    signal input stageId;
    // private
    signal input secret;
    signal input nullifier;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    component commit = Poseidon(2);
    commit.inputs[0] <== secret;
    commit.inputs[1] <== nullifier;

    component nh = Poseidon(2);
    nh.inputs[0] <== nullifier;
    nh.inputs[1] <== stageId;
    nh.out === nullifierHash;

    component hashers[levels];
    component muxL[levels];
    component muxR[levels];
    signal cur[levels + 1];
    cur[0] <== commit.out;
    for (var i = 0; i < levels; i++) {
        pathIndices[i] * (1 - pathIndices[i]) === 0;
        muxL[i] = Mux1();
        muxL[i].c[0] <== cur[i];
        muxL[i].c[1] <== pathElements[i];
        muxL[i].s <== pathIndices[i];
        muxR[i] = Mux1();
        muxR[i].c[0] <== pathElements[i];
        muxR[i].c[1] <== cur[i];
        muxR[i].s <== pathIndices[i];
        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== muxL[i].out;
        hashers[i].inputs[1] <== muxR[i].out;
        cur[i + 1] <== hashers[i].out;
    }
    root === cur[levels];
}

component main {public [root, nullifierHash, stageId]} = Membership(10);
