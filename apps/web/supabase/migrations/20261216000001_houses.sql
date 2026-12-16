-- Public profile of a house of worship (src/lib/house.ts, src/lib/server/houses.ts): name, address, description,
-- a cover photo and public contacts (map, WhatsApp, phone, email, website, social media), edited by its stewards
-- on the board. A house is its board (the same stewards on every program), so the id is a hash of the sorted
-- steward addresses; faith and city stay on the programs.
-- Additive: nothing that moves money reads this table. Until it is applied, house pages show what the programs
-- say and the edit form explains that saving waits for this migration. Server routes only, so RLS, no policies.

create table houses (
  id                 text primary key check (id ~ '^h[0-9a-z]{13}$'),
  stewards           text[] not null,
  name               text not null check (char_length(name) between 3 and 120),
  address            text not null default '' check (char_length(address) <= 200),
  about              text not null default '' check (char_length(about) <= 1500),
  photo_url          text,
  photo_name         text,
  photo_content_type text,
  photo_sha256       text,
  links              jsonb not null default '{}'::jsonb,   -- {maps, whatsapp, phone, email, website, instagram, ...}
  updated_at         timestamptz not null default now(),
  updated_by         text not null
);

alter table houses enable row level security;
