-- Full Orbit: programs created from now on are version 2. Their escrow approver (approver_account) is the
-- steward-account contract, which enforces the objection hold on chain, and donations go through the v3 registry's
-- donate(), which moves the USDC and registers the commitment in one transaction. registry_contract_id names that
-- registry; null means the legacy global registry (NEXT_PUBLIC_REGISTRY_CONTRACT_ID at the time of creation).
-- Additive: version 1 programs read and write exactly as before.

alter table programs add column version smallint not null default 1 check (version in (1, 2));
alter table programs add column registry_contract_id text;
