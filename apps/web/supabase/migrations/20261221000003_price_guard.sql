-- Full Orbit item 3: the multi-oracle price guard result each payout passed (contracts/contracts/price-guard,
-- read by simulation before paying). JSON with the guard contract id, verdict, median and every source's price,
-- timestamp, age, max age and freshness; prices are integer strings at `decimals` places.
-- Additive and nullable: until it is applied, payouts are saved without it (the store retries without the column).

alter table payouts add column oracle_guard jsonb;
