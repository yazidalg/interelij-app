# Anonymous objections (ZK)

Donors can object to a stage without revealing who they are. A zero-knowledge proof convinces the registry contract of two things: "I made one of this program's donations" and "I have not objected to this stage before". It reveals nothing else.

## When you donate

Your browser generates two random numbers, a `secret` and a `nullifier`, and computes

```
commitment = Poseidon(secret, nullifier)
```

Only the commitment is sent. After the server checks your USDC actually reached the escrow, it registers the commitment in the **registry contract**, which adds it as a leaf of the program's Poseidon Merkle tree (10 levels, up to 1024 donations per program). Your secret and nullifier are saved as one string, `ijsecret-…`, which you keep.

## When you object

Your browser downloads the tree's leaves, finds your leaf, and builds a **Groth16 proof** (Circom circuit, snarkjs in the browser) with:

| Public inputs | Private inputs (never leave your device) |
|---|---|
| `root`: the program's Merkle root | `secret`, `nullifier` |
| `nullifierHash = Poseidon(nullifier, stageId)` | The Merkle path to your leaf |
| `stageId` | |

The circuit checks that your commitment is in the tree under `root` and that `nullifierHash` was computed from your nullifier for this stage. The proof is relayed by intereliJ's server, so your wallet address is not attached to the transaction.

## On chain

The registry's `submit_objection`:

1. checks the stage's objection window is open,
2. checks `root` is a known root of the program's tree,
3. checks `nullifierHash` has not been used for this stage,
4. verifies the Groth16 proof with Soroban's BN254 host functions (about 28 to 31 million of the 400 million instruction budget),
5. stores the nullifier and adds one to the stage's objection count.

`is_held(program, stage)` is true when `objections × 3 ≥ registered donations`.

Because the nullifier hash depends on the stage, the same donation can object once to stage 1 and once to stage 2, but never twice to the same stage. Nobody can link the two objections to each other or to the donation.

## Parameters

* Poseidon parameters on Soroban match circomlib's (checked in the day 1 spike).
* Trusted setup: the public PSE Perpetual Powers of Tau plus one local phase 2 contribution. Good enough for testnet; a real launch needs a multi-party ceremony.

## How anonymous is it?

You are hidden among every donation registered in the same program. With 5 demo donations that is 1 in 5, and less if donation timing gives you away. Anonymity is per donation, not per person: someone who gave twice can object twice.
