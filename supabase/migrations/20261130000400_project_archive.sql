begin;

create schema if not exists erp_private;
grant usage on schema erp_private to authenticated;

-- Only policies invoke this function. A missing legacy project is distinct from an archived one.
create function erp_private.project_is_archived(project_owner uuid, project_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.project_studio_documents d
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(d.payload->'clientProjects') = 'array'
        then d.payload->'clientProjects' else '[]'::jsonb end
    ) p
    where d.owner_id = project_owner and d.document = 'studio'
      and p->>'id' = project_key and p->>'archivedAt' is not null
  )
$$;
revoke all on function erp_private.project_is_archived(uuid,text) from public,anon;
grant execute on function erp_private.project_is_archived(uuid,text) to authenticated;

create policy active_project_grants on public.erp_module_grants
as restrictive for select to authenticated
using (manager_id = (select auth.uid()) or project_id = ''
  or not erp_private.project_is_archived(manager_id,project_id));

create policy active_project_tasks on public.erp_project_tasks
as restrictive for all to authenticated
using (not erp_private.project_is_archived(manager_id,project_id))
with check (not erp_private.project_is_archived(manager_id,project_id));

commit;
