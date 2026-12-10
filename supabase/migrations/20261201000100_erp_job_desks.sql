begin;

create table public.erp_job_desks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 180)
);
create unique index erp_job_desks_unique_name on public.erp_job_desks (lower(name));

insert into public.erp_job_desks (name) values
  ('AI Visual Development Artist'),
  ('Generative AI Video Specialist'),
  ('AI Voice & Dialogue Specialist'),
  ('Video Editor & Post-Production Specialist'),
  ('Film Director & Creative Direction'),
  ('Creative Development & Storyboard Artist'),
  ('Screenwriter & Script Development Specialist'),
  ('Production Project Manager');

alter table public.erp_job_desks enable row level security;
revoke all on public.erp_job_desks from public, anon, authenticated;
grant select, insert (name), update (name), delete on public.erp_job_desks to authenticated;

create policy job_desks_superuser on public.erp_job_desks for all to authenticated
using (exists (select 1 from public.erp_ceo where user_id = (select auth.uid())))
with check (exists (select 1 from public.erp_ceo where user_id = (select auth.uid())));

create policy job_desks_hr_read on public.erp_job_desks for select to authenticated
using (exists (
  select 1 from public.erp_module_grants g
  join public.pm_team_accounts a on (a.manager_id, a.member_id) = (g.manager_id, g.member_id)
  where a.user_id = (select auth.uid()) and g.module = 'hr' and g.project_id = ''
    and now() >= a.starts_at and now() < a.expires_at
    and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
));

commit;
