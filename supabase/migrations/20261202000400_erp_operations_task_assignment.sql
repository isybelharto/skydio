begin;

alter table public.erp_work_items
  add column task_assignee_id uuid,
  add column task_start_date date,
  add constraint erp_operation_task_assignment_scope check (
    (task_assignee_id is null and task_start_date is null)
    or (module = 'operations' and kind in ('Epic', 'Story', 'Task') and project_id = '')
  ),
  add constraint erp_operation_task_schedule check (
    task_start_date is null or due_date is null or task_start_date <= due_date
  );

-- Expose only the people picker fields to users who can edit the task board.
create function erp_private.operations_task_people()
returns table (id uuid, name text, job text)
language sql stable security definer set search_path = '' as $$
  select (person->>'id')::uuid, left(btrim(person->>'name'),180), left(person->>'job',180)
  from public.erp_ceo c
  join public.project_studio_documents d on d.owner_id = c.user_id and d.document = 'team'
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(d.payload) = 'array' then d.payload else '[]'::jsonb end
  ) as roster(person)
  where (c.user_id = (select auth.uid()) or exists (
    select 1 from public.pm_team_accounts a
    join public.erp_module_grants g using (manager_id, member_id)
    where a.manager_id = c.user_id and a.user_id = (select auth.uid())
      and (select auth.jwt()->'app_metadata'->>'pm_team_member') = 'true'
      and g.module = 'operations' and g.project_id = '' and g.can_edit
      and now() >= a.starts_at and now() < a.expires_at
      and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
  ))
  and person->>'id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  and btrim(person->>'name') <> ''
$$;
revoke all on function erp_private.operations_task_people() from public, anon;
grant execute on function erp_private.operations_task_people() to authenticated;

create function public.erp_operations_task_people()
returns table (id uuid, name text, job text)
language sql stable security invoker set search_path = '' as $$
  select * from erp_private.operations_task_people()
$$;
revoke all on function public.erp_operations_task_people() from public, anon;
grant execute on function public.erp_operations_task_people() to authenticated;

create function erp_private.operation_task_assign()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.task_assignee_id is not distinct from old.task_assignee_id then
    if new.task_assignee_id is not null then new.party := old.party; end if;
    return new;
  end if;
  if new.task_assignee_id is not null then
    select p.name into new.party
    from erp_private.operations_task_people() p where p.id = new.task_assignee_id;
    if not found then raise foreign_key_violation using message = 'PIC tidak ditemukan di direktori HR.'; end if;
  elsif tg_op = 'UPDATE' then
    new.party := '';
  end if;
  return new;
end;
$$;
revoke all on function erp_private.operation_task_assign() from public, anon, authenticated;
create trigger erp_operation_task_assign
  before insert or update of task_assignee_id, party on public.erp_work_items
  for each row execute function erp_private.operation_task_assign();

commit;
