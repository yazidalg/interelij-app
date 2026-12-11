-- intereliJ: programs (one Trustless Work multi-release escrow each) and donations.
-- Server routes use the service role key; RLS allows public reads only (funds are public on chain anyway).

create table if not exists programs (
  id                 text primary key,
  created_at         timestamptz not null default now(),
  name               text not null,
  worship_type       text not null check (worship_type in ('mosque', 'church', 'temple', 'vihara', 'other')),
  city               text not null,
  description        text not null,
  target_idr         bigint not null check (target_idr > 0),
  idr_per_usdc       numeric not null,
  stages             jsonb not null,
  preset             text not null,
  stewards           text[] not null,
  approvals_target   int not null,
  creator            text not null,
  approver_account   text not null,
  approver_tx_hash   text not null,
  escrow_contract_id text not null unique,
  deploy_tx_hash     text not null,
  payout_account     text not null
);

create table if not exists donations (
  receipt_code text primary key,
  program_id   text not null references programs (id),
  tx_hash      text not null unique,
  amount_usdc  numeric not null check (amount_usdc > 0),
  created_at   timestamptz not null default now(),
  -- Poseidon commitment registered in the registry contract (Dec 9-10 ZK step).
  commitment   text unique
);
create index if not exists donations_program_idx on donations (program_id, created_at desc);

alter table programs enable row level security;
alter table donations enable row level security;
create policy "programs are public" on programs for select using (true);
create policy "donations are public" on donations for select using (true);
