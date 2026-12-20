#!/bin/sh
# Spike 09: how often do the two testnet USDC/USD oracles update?
# Reads Reflector's last records and RedStone's stored price history, prints each write time and the gap to the
# previous one, and the age of the latest reading now. Read-only (simulation, nothing is sent).
# Usage: sh spikes/09-price-guard/run.sh   (needs the `stellar` CLI and any funded identity, default "item3")
# IDs: https://developers.stellar.org/docs/data/oracles/oracle-providers (checked on chain in docs/SPIKES.md R3).
SRC=${SOURCE:-item3}
REFLECTOR=${REFLECTOR:-CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63}
REDSTONE=${REDSTONE:-CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3}
call() { id=$1; shift; stellar contract invoke --id "$id" --source "$SRC" --network testnet --send=no -- "$@" 2>/dev/null | tail -1; }

NOW=$(date -u +%s)
echo "now: $NOW ($(date -u '+%Y-%m-%d %H:%M:%S UTC'))"

echo "== Reflector $REFLECTOR"
echo "resolution: $(call "$REFLECTOR" resolution)s  decimals: $(call "$REFLECTOR" decimals)  last_timestamp: $(call "$REFLECTOR" last_timestamp)"
echo "lastprice(USDC): $(call "$REFLECTOR" lastprice --asset '{"Other":"USDC"}')"
call "$REFLECTOR" prices --asset '{"Other":"USDC"}' --records 12 | node "$(dirname "$0")/gaps.mjs" "$NOW" s

echo "== RedStone $REDSTONE"
echo "read_price_data_for_feed(USDC): $(call "$REDSTONE" read_price_data_for_feed --feed_id USDC)"
call "$REDSTONE" read_price_history --feed_id USDC --limit 50 | node "$(dirname "$0")/gaps.mjs" "$NOW" ms
