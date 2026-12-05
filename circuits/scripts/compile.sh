#!/bin/sh
# Compiles circuits to build/. Requires the circom 2 binary on PATH
# (https://docs.circom.io/getting-started/installation/).
set -e
cd "$(dirname "$0")/.."
command -v circom >/dev/null || { echo "circom not found on PATH"; exit 1; }
mkdir -p build
circom src/objection.circom --r1cs --wasm --sym -o build
