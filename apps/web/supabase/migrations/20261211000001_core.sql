-- intereliJ core schema. The app talks to Postgres only from server routes with the service role key,
-- so RLS is enabled everywhere with no public policies: the browser's anon key can read nothing
-- (donations hold receipt codes and commitments). On-chain data stays the source of truth for funds.

create table programs (
  id                 text primary key,
  created_at         timestamptz not null default now(),
  name               text not null,
  worship_type       text not null check (worship_type in ('mosque', 'church', 'temple', 'vihara', 'other')),
  city               text not null,
  description        text not null,
  target_idr         bigint not null check (target_idr > 0),
  idr_per_usdc       numeric not null,
  stages             jsonb not null,           -- [{title, amountIdr, amountUsdc}], fixed at creation
  preset             text not null,
  stewards           text[] not null,
  approvals_target   int not null,
  creator            text not null,
  approver_account   text not null,            -- classic multisig account, the escrow's TW approver
  approver_tx_hash   text not null,
  escrow_contract_id text not null unique,
  deploy_tx_hash     text not null,
  payout_account     text not null
);

create table donations (
  receipt_code       text primary key,         -- IJ-XXXX
  program_id         text not null references programs (id),
  tx_hash            text not null unique,     -- USDC deposit into the escrow
  amount_usdc        numeric not null check (amount_usdc > 0),
  created_at         timestamptz not null default now(),
  commitment         text,                     -- Poseidon(secret, nullifier), decimal
  leaf_index         int,                      -- position in the registry's Merkle tree
  commitment_tx_hash text,
  unique (program_id, commitment),
  unique (program_id, leaf_index)
);
create index donations_program_idx on donations (program_id, created_at desc);

-- Stage lifecycle: requested (invoice, objection window) -> approved (2 of 3) -> released.
create table stages (
  program_id           text not null references programs (id),
  stage                int not null check (stage >= 0),
  status               text not null check (status in ('requested', 'approved', 'released')),
  requested_by         text not null,
  requested_at         timestamptz not null,
  note                 text not null default '',
  invoice_url          text not null,
  invoice_name         text not null,
  invoice_content_type text not null,
  invoice_sha256       text not null,
  window_tx_hash       text not null,          -- registry: objections opened
  evidence_tx_hash     text,                   -- TW milestone status + invoice link
  approve_tx_hash      text,
  approved_at          timestamptz,
  release_tx_hash      text,
  released_at          timestamptz,
  primary key (program_id, stage)
);

-- Approve-milestone XDRs collecting steward signatures. One attempt per row; at most one pending per stage.
create table approvals (
  tx_hash     text primary key,                -- hash of the unsigned tx (signatures do not change it)
  program_id  text not null,
  stage       int not null,
  xdr         text not null,                   -- with the signatures collected so far
  signers     text[] not null default '{}',
  status      text not null check (status in ('pending', 'submitted', 'dropped')),
  created_at  timestamptz not null,
  expires_at  timestamptz not null,
  foreign key (program_id, stage) references stages (program_id, stage)
);
create unique index approvals_one_pending on approvals (program_id, stage) where status = 'pending';

-- Rupiah payout per released stage (Gaian, or the labelled mock while the sandbox is down).
create table payouts (
  program_id      text not null,
  stage           int not null,
  mock            boolean not null,
  order_id        text not null,
  status          text not null,
  fiat_amount     numeric not null,
  fiat_currency   text not null,
  settlement_usdc numeric not null,
  exchange_rate   numeric not null,
  deposit_tx_hash text,
  updated_at      timestamptz not null,
  primary key (program_id, stage),
  foreign key (program_id, stage) references stages (program_id, stage)
);

-- Verified anonymous objections, mirrored from registry events. No donor identity exists to store.
create table objections (
  program_id     text not null references programs (id),
  stage          int not null,
  nullifier_hash text not null,
  tx_hash        text not null unique,
  count_after    int not null,
  created_at     timestamptz not null default now(),
  primary key (program_id, stage, nullifier_hash)
);

alter table programs enable row level security;
alter table donations enable row level security;
alter table stages enable row level security;
alter table approvals enable row level security;
alter table payouts enable row level security;
alter table objections enable row level security;
