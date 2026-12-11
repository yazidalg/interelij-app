-- Registry Merkle leaf for each donation's commitment (registered by the backend after the deposit check).
alter table donations add column if not exists leaf_index int;
alter table donations add column if not exists commitment_tx_hash text;
create unique index if not exists donations_program_leaf_idx on donations (program_id, leaf_index);
