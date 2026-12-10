begin;
set local lock_timeout = '5s';
alter table public.erp_marketing_content drop constraint erp_marketing_content_ip_name_check;
alter table public.erp_marketing_content add constraint erp_marketing_content_ip_name_check
check (ip_name is null or (kind in ('ip','video') and ip_name in ('Skydio','MOI','Layar Rasa','Setan Nyaris Sarjana','Imah Abi')));
commit;
