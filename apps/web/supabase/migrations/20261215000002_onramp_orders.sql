-- Donor top-ups in local currency (src/lib/server/onramp.ts, ONRAMP_MODE). With the labelled mock, the local
-- payment is simulated and real testnet USDC is sent from the demo faucet account; a live Stellar anchor
-- (SEP-24 deposit, SEP-38 quote) fills the same row. Server routes only (service role), so RLS with no policies.
-- Additive: nothing else reads this table. Until it is applied the app keeps orders in memory.

create table onramp_orders (
  id           text primary key,               -- onr_<16 hex>
  country      text not null check (country in ('ID', 'MY', 'SG', 'PH', 'TH', 'VN', 'BN', 'KH', 'LA', 'MM')),
  currency     text not null check (currency in ('IDR', 'MYR', 'SGD', 'PHP', 'THB', 'VND', 'BND', 'KHR', 'LAK', 'MMK')),
  fiat_amount  numeric not null check (fiat_amount > 0),
  usdc_amount  numeric not null check (usdc_amount > 0),
  rate         numeric not null check (rate > 0),          -- market local currency per USDC, before the fee
  rate_source  text not null default 'indicative',         -- coingecko | er-api | indicative
  fee          numeric not null default 0 check (fee >= 0), -- USDC, already taken out of usdc_amount
  destination  text not null,                              -- donor wallet, G... or C...
  provider     text not null,                              -- 'mock' or the anchor's id
  mock         boolean not null default true,
  status       text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  tx_hash      text,                                       -- USDC transfer to the destination
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (status <> 'completed' or tx_hash is not null)
);
create index onramp_orders_destination_idx on onramp_orders (destination, created_at desc);

alter table onramp_orders enable row level security;
