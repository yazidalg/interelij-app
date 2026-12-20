#!/bin/sh
# Simulate `check("USDC")` on the deployed price guards (read-only, nothing is sent).
# GUARD: per-source max age (Reflector 15 min, RedStone 13 h), the one the app uses.
# STRICT: the same contract with 15 min for both sources, to show what the plain rule gives on testnet.
SRC=${SOURCE:-item3}
GUARD=${GUARD:-CCXA6SCA3LDGWUIJCCQBF7XSPMZRUKA6KRTAVGV2G3LHLI7Z6DOC45OP}
STRICT=${STRICT:-CBPQ5M3LMVKGBQR3YRFO77T22277NQ6NMEN3M56BUOY5FGVKYH467JBD}
echo "now: $(date -u +%s) ($(date -u '+%Y-%m-%d %H:%M:%S UTC'))"
for id in "$GUARD" "$STRICT"; do
  echo "== $id"
  stellar contract invoke --id "$id" --source "$SRC" --network testnet --send=no -- check --asset USDC 2>/dev/null | tail -1
done
