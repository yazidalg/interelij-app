#!/bin/sh
# Builds the objection circuit and its Groth16 keys, then copies what the browser needs to apps/web/public/zk/.
#   circuits/build/objection.r1cs, objection_js/objection.wasm, objection.zkey, verification_key.json
# Phase 1: PSE Perpetual Powers of Tau, contribution 80, 2^13 (circuit has ~6.2k constraints).
# Phase 2: one local contribution. Fine for a testnet demo; a real launch needs a multi-party phase 2.
set -e
cd "$(dirname "$0")/.."
BIN=node_modules/.bin
mkdir -p build
PTAU=build/pot13.ptau
[ -f "$PTAU" ] || curl -sfL -o "$PTAU" https://pse-trusted-setup-ppot.s3.eu-central-1.amazonaws.com/pot28_0080/ppot_0080_13.ptau

# circom2 (WASI) only sees files under its cwd, and pnpm symlinks point into the repo root, so run it from there.
(cd .. && circuits/$BIN/circom2 circuits/src/objection.circom --r1cs --wasm -l circuits/node_modules -o circuits/build)
$BIN/snarkjs groth16 setup build/objection.r1cs "$PTAU" build/objection_0.zkey
$BIN/snarkjs zkey contribute build/objection_0.zkey build/objection.zkey -n="intereliJ dev" -e="$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')"
$BIN/snarkjs zkey export verificationkey build/objection.zkey build/verification_key.json
rm build/objection_0.zkey

OUT=../apps/web/public/zk
mkdir -p "$OUT"
cp build/objection_js/objection.wasm build/objection.zkey build/verification_key.json "$OUT/"
echo "circuit built; copied wasm, zkey and verification key to apps/web/public/zk"
