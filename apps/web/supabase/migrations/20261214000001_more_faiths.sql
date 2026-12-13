-- Every faith from the team prototype: add Klenteng (Confucian, Taoist) and synagogue. 'temple' stays and means
-- pura (Hindu temple), so existing rows keep their meaning.
alter table programs drop constraint programs_worship_type_check;
alter table programs add constraint programs_worship_type_check
  check (worship_type in ('mosque', 'church', 'temple', 'vihara', 'klenteng', 'synagogue', 'other'));
