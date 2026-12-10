begin;

-- Preserve the existing module catalog and add project-specific grants.
alter table public.erp_module_grants drop constraint erp_module_grants_module_check;
alter table public.erp_module_grants add constraint erp_module_grants_module_check check (
  module in ('finance','marketing','sales','technology','operations')
  or (module='hr' and project_id='')
  or (module='project' and project_id<>'')
);

create table public.erp_project_tasks (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null default auth.uid() references public.erp_ceo(user_id),
  project_id text not null check(length(project_id) between 1 and 180),
  project_name text not null,
  member_id uuid not null,
  job text not null check(length(trim(job)) between 1 and 180),
  responsibility text not null check(length(trim(responsibility)) between 1 and 2000),
  due_date date not null,
  progress smallint not null default 0 check(progress between 0 and 100)
);
create index erp_tasks_member_project on public.erp_project_tasks(manager_id,member_id,project_id);
alter table public.erp_project_tasks enable row level security;
revoke all on public.erp_project_tasks from public,anon,authenticated;
grant select, insert, update(progress) on public.erp_project_tasks to authenticated;

create policy task_owner on public.erp_project_tasks for all to authenticated
using(manager_id=(select auth.uid()) and exists(select 1 from public.erp_ceo where user_id=(select auth.uid())))
with check(manager_id=(select auth.uid()) and exists(select 1 from public.erp_ceo where user_id=(select auth.uid()))
  and exists(select 1 from public.project_studio_documents d cross join lateral jsonb_array_elements(d.payload->'clientProjects') p
             where d.owner_id=manager_id and d.document='studio' and p->>'id'=project_id)
  and exists(select 1 from public.project_studio_documents d cross join lateral jsonb_array_elements(case when d.document='team' then d.payload else '[]'::jsonb end) m
             where d.owner_id=manager_id and d.document='team' and m->>'id'=member_id::text));

-- Invoker reads use both existing RLS policies, including contract and grant expiry.
create function public.erp_task_member_allowed(owner uuid, person uuid, project_key text, for_edit boolean)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.pm_team_accounts a join public.erp_module_grants g
    on (g.manager_id,g.member_id)=(a.manager_id,a.member_id)
    where a.user_id=(select auth.uid()) and (a.manager_id,a.member_id)=(owner,person)
    and now()>=a.starts_at and now()<a.expires_at and g.module='project' and g.project_id=project_key
    and g.expires_on>=(now() at time zone 'Asia/Jakarta')::date and (not for_edit or g.can_edit))
$$;
revoke all on function public.erp_task_member_allowed(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.erp_task_member_allowed(uuid,uuid,text,boolean) to authenticated;
create policy own_tasks on public.erp_project_tasks for select to authenticated
using(public.erp_task_member_allowed(manager_id,member_id,project_id,false));
create policy own_progress on public.erp_project_tasks for update to authenticated
using(public.erp_task_member_allowed(manager_id,member_id,project_id,true))
with check(public.erp_task_member_allowed(manager_id,member_id,project_id,true));
commit;
