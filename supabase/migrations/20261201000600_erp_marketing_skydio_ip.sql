begin;

alter table public.erp_marketing_content add column ip_name text;
alter table public.erp_marketing_content add constraint erp_marketing_content_ip_name_check
  check (ip_name is null or (kind = 'ip' and ip_name in ('MOI','Layar Rasa','Setan Nyaris Sarjana','Imah Abi')));

grant insert (ip_name) on public.erp_marketing_content to authenticated;

commit;
