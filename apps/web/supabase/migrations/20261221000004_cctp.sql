-- Cross-chain gifts over Circle CCTP V2 (Full Orbit item 4; src/lib/server/cctp.ts, cctp-store.ts). A donor burns
-- USDC on an EVM testnet with their own Stellar wallet as the final recipient; the backend fetches Circle's
-- attestation and calls CctpForwarder.mint_and_forward on Stellar. One row per burn: it makes the relay idempotent
-- and links both chains' tx hashes to the donation the donor then makes with that USDC.
-- Additive and optional: nothing that moves money reads it. Until it is applied the app keeps these rows in memory.
-- Server routes only (service role), so RLS with no policies.

create table cctp_transfers (
  burn_tx_hash      text primary key check (burn_tx_hash ~ '^0x[0-9a-f]{64}$'),  -- EVM burn tx, lowercase
  source_domain     integer not null check (source_domain in (0, 3, 6)),        -- CCTP domain: Ethereum, Arbitrum, Base Sepolia
  recipient         text not null,                                              -- donor's Stellar wallet (G... or C...)
  minted_units      numeric check (minted_units > 0),                           -- USDC minted, 7-decimal Stellar units
  status            text not null default 'attesting' check (status in ('attesting', 'minting', 'minted', 'failed')),
  mint_tx_hash      text,                                                       -- Stellar mint_and_forward tx
  donation_tx_hash  text,                                                       -- the donation that gave this USDC
  error             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index cctp_transfers_donation_idx on cctp_transfers (donation_tx_hash) where donation_tx_hash is not null;

alter table cctp_transfers enable row level security;
