-- Stage lifecycle per program: request + invoice, pending approval signatures, release, payout.
-- The row body is the app's StageState JSON; program_id + stage are the key.
create table if not exists stages (
  program_id text not null references programs (id),
  stage      int  not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (program_id, stage)
);
alter table stages enable row level security;
create policy "stages are public" on stages for select using (true);

-- Public bucket: invoices are part of the public record.
insert into storage.buckets (id, name, public) values ('invoices', 'invoices', true) on conflict (id) do nothing;
