begin;

alter table public.erp_module_grants drop constraint erp_module_grants_module_check;
alter table public.erp_module_grants add constraint erp_module_grants_module_check check (
  module in ('finance','marketing','sales','technology','operations')
  or (module in ('hr','dashboard') and project_id='')
  or (module='project' and project_id<>'')
);

create table public.erp_dashboard_notes (
  id uuid primary key,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  notes text not null default '' check (char_length(notes) <= 4000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now()
);
alter table public.erp_dashboard_notes enable row level security;
revoke all on public.erp_dashboard_notes from public, anon, authenticated;
grant select, insert (id,title,notes), update (title,notes,revision) on public.erp_dashboard_notes to authenticated;

create function public.erp_dashboard_note_access(for_edit boolean)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists (select 1 from public.erp_ceo where user_id = (select auth.uid()))
    or exists (
      select 1 from public.erp_module_grants
      where module='dashboard' and project_id='' and (not for_edit or can_edit)
        and expires_on >= (now() at time zone 'Asia/Jakarta')::date
    )
$$;
revoke all on function public.erp_dashboard_note_access(boolean) from public, anon;
grant execute on function public.erp_dashboard_note_access(boolean) to authenticated;
create policy dashboard_notes_read on public.erp_dashboard_notes for select to authenticated
using (public.erp_dashboard_note_access(false));
create policy dashboard_notes_add on public.erp_dashboard_notes for insert to authenticated
with check (public.erp_dashboard_note_access(true));
create policy dashboard_notes_edit on public.erp_dashboard_notes for update to authenticated
using (public.erp_dashboard_note_access(true)) with check (public.erp_dashboard_note_access(true));

commit;
