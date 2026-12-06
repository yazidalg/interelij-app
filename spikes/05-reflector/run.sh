#!/bin/sh
# Spike 5: read Reflector's testnet FX oracle and check for an IDR feed.
# Address from https://developers.stellar.org/docs/data/oracles/oracle-providers (verified on chain below).
# Usage: sh spikes/05-reflector/run.sh   (needs `stellar` CLI and identity "spike")
FX=${REFLECTOR_FX:-CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W}
call() { stellar contract invoke --id "$FX" --source spike --network testnet -- "$@" 2>&1 | tail -1; }

echo "contract:   $FX"
echo "base:       $(call base)"
echo "decimals:   $(call decimals)"
echo "resolution: $(call resolution)s"
ASSETS=$(call assets)
echo "assets:     $ASSETS"
echo "last ts:    $(call last_timestamp)"
for sym in IDR EUR SGD MYR; do
  echo "lastprice($sym): $(call lastprice --asset "{\"Other\":\"$sym\"}")"
done

if echo "$ASSETS" | grep -q '"IDR"'; then echo "IDR feed: PRESENT"; echo PASS; else echo "IDR feed: ABSENT"; echo FAIL; fi
