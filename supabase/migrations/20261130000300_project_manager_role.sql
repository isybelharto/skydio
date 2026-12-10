begin;

alter table public.erp_module_grants
  add column project_role text not null default 'member',
  add column project_label text,
  add constraint erp_module_grants_project_role_check check (
    project_role = 'member' or (project_role = 'manager' and module = 'project' and project_id <> '')
  );

create function public.erp_project_manager_allowed(owner uuid, project_key text, for_edit boolean)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1
    from public.pm_team_accounts a
    join public.erp_module_grants g on (g.manager_id,g.member_id)=(a.manager_id,a.member_id)
    where a.user_id = (select auth.uid()) and a.manager_id = owner
      and now() >= a.starts_at and now() < a.expires_at
      and g.module = 'project' and g.project_id = project_key and g.project_role = 'manager'
      and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
      and (not for_edit or g.can_edit)
  );
$$;

revoke all on function public.erp_project_manager_allowed(uuid,text,boolean) from public,anon;
grant execute on function public.erp_project_manager_allowed(uuid,text,boolean) to authenticated;

create policy delegated_project_manager_read on public.erp_project_tasks for select to authenticated
using(public.erp_project_manager_allowed(manager_id,project_id,false));
create policy delegated_project_manager_progress on public.erp_project_tasks for update to authenticated
using(public.erp_project_manager_allowed(manager_id,project_id,true))
with check(public.erp_project_manager_allowed(manager_id,project_id,true));

commit;
