-- Reflector USDC/USD read just before each payout (spike 05: no IDR feed, so USD only).
alter table payouts add column oracle_usdc_usd numeric;
alter table payouts add column oracle_timestamp timestamptz;
alter table payouts add column oracle_contract text;
alter table payouts add column oracle_stale boolean;
