-- ASEAN houses of worship: a program has a country and a local currency (one of the ten ASEAN pairs), and its
-- target and stage amounts are in that currency. Additive: every existing program is Indonesian and in rupiah,
-- so the defaults and the backfill keep it exactly as it was. target_idr and idr_per_usdc stay (still written for
-- rupiah programs) but may be null for programs in another currency.

alter table programs add column country text not null default 'ID';
alter table programs add column currency text not null default 'IDR';
alter table programs add column target_fiat numeric;
alter table programs add column fiat_per_usdc numeric;

alter table programs add constraint programs_country_check
  check (country in ('ID', 'MY', 'SG', 'PH', 'TH', 'VN', 'BN', 'KH', 'LA', 'MM'));
alter table programs add constraint programs_currency_check
  check (currency in ('IDR', 'MYR', 'SGD', 'PHP', 'THB', 'VND', 'BND', 'KHR', 'LAK', 'MMK'));
-- Each country pays out in its own currency.
alter table programs add constraint programs_country_currency_check
  check ((country, currency) in (('ID', 'IDR'), ('MY', 'MYR'), ('SG', 'SGD'), ('PH', 'PHP'), ('TH', 'THB'),
                                 ('VN', 'VND'), ('BN', 'BND'), ('KH', 'KHR'), ('LA', 'LAK'), ('MM', 'MMK')));

update programs set target_fiat = target_idr, fiat_per_usdc = idr_per_usdc where target_fiat is null;
-- Not "not null": a deploy still on the rupiah-only code writes target_idr/idr_per_usdc alone, and the app reads
-- those as the fallback. Every program needs one of the two pairs.
alter table programs add constraint programs_target_fiat_check check (target_fiat > 0);
alter table programs add constraint programs_target_present_check
  check ((target_fiat is not null and fiat_per_usdc is not null) or (target_idr is not null and idr_per_usdc is not null));

-- Stages jsonb: [{title, amountIdr, amountUsdc}] gains amountFiat (same value for rupiah programs).
update programs
set stages = (
  select jsonb_agg(case when s ? 'amountFiat' then s else s || jsonb_build_object('amountFiat', s -> 'amountIdr') end order by i)
  from jsonb_array_elements(stages) with ordinality as e(s, i)
)
where jsonb_typeof(stages) = 'array' and jsonb_array_length(stages) > 0;

alter table programs alter column target_idr drop not null;
alter table programs alter column idr_per_usdc drop not null;
