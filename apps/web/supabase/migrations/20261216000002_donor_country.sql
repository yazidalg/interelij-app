-- Where a donor lives, when they choose to share it (the donor profile's "Living in", sent as a country code with
-- the donation). House pages show only totals per country; the API never lists it per donation.
-- Additive and nullable: until it is applied, donations are saved without the country.

alter table donations add column donor_country text check (donor_country in ('MY', 'BN', 'SG', 'TW', 'HK', 'KR', 'SA', 'AE'));
