-- Report after a stage is released: the paid receipt(s) and photos of the work, posted by a steward. Donors see it
-- on the program page and in the news; the next stage can only be requested once the previous one has its report.
-- Files live in the invoices bucket; this row lists them.
create table stage_reports (
  program_id  text not null references programs (id),
  stage       int not null,
  created_at  timestamptz not null default now(),
  created_by  text not null,
  note        text not null default '',
  receipts    jsonb not null,
  photos      jsonb not null,
  primary key (program_id, stage)
);

alter table stage_reports enable row level security;
