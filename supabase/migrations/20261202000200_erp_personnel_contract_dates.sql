begin;

-- Keep the five-argument RPC available for older clients.
-- Only personnel fields are writable here. Login dates stay in pm_team_accounts.
create function public.erp_hr_save_personnel(
  member uuid, person_name text, job text, months int, expected bigint,
  starts_on date, ends_on date
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  manager uuid;
  roster jsonb;
  idx int;
  rev bigint;
  item jsonb;
begin
  select a.manager_id into manager
  from public.pm_team_accounts a
  join public.erp_module_grants g using (manager_id, member_id)
  join public.erp_ceo c on c.user_id = a.manager_id
  where a.user_id = actor and now() >= a.starts_at and now() < a.expires_at
    and g.module = 'hr' and g.project_id = '' and g.can_edit
    and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date;
  if manager is null then raise insufficient_privilege; end if;

  if person_name is null or length(trim(person_name)) not between 1 and 180
    or job is null or length(trim(job)) not between 1 and 180
    or months is null or months not in (3, 6, 9, 12)
    or starts_on is null or ends_on is null or ends_on < starts_on
    or starts_on < date '1000-01-01' or ends_on > date '9999-12-31' then
    raise invalid_parameter_value using message = 'Invalid personnel fields';
  end if;

  select payload, revision into roster, rev from public.project_studio_documents
  where owner_id = manager and document = 'team' for update;
  if not found or expected is distinct from rev then return false; end if;

  if member is not null then
    select (n - 1)::int into idx
    from jsonb_array_elements(roster) with ordinality as t(value, n)
    where value->>'id' = member::text;
    if not found then return false; end if;
  end if;

  if (roster->idx->>'job') is distinct from job and not exists (
    select 1 from public.erp_job_desks where name = job
  ) then
    raise invalid_parameter_value using message = 'Invalid job desk';
  end if;

  item := jsonb_build_object(
    'name', trim(person_name), 'job', job, 'contract', months::text || ' bulan',
    'contractStart', to_char(starts_on, 'YYYY-MM-DD'),
    'contractEnd', to_char(ends_on, 'YYYY-MM-DD')
  );
  if member is null then
    roster := roster || jsonb_build_array(item || jsonb_build_object('id', gen_random_uuid()));
  else
    roster := jsonb_set(roster, array[idx::text], (roster->idx) || item);
  end if;

  update public.project_studio_documents set payload = roster, revision = rev + 1
  where owner_id = manager and document = 'team';
  return true;
end;
$$;

revoke all on function public.erp_hr_save_personnel(uuid, text, text, int, bigint, date, date)
  from public, anon;
grant execute on function public.erp_hr_save_personnel(uuid, text, text, int, bigint, date, date)
  to authenticated;

commit;
