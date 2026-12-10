begin;

create function public.erp_operations_scope(scope text, edit_required boolean)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists (select 1 from public.erp_ceo where user_id = (select auth.uid()))
    or exists (
      select 1 from public.erp_module_grants g
      where g.module = 'operations' and g.project_id in ('', scope)
        and (not edit_required or g.can_edit)
        and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
    )
$$;
revoke all on function public.erp_operations_scope(text,boolean) from public, anon;
grant execute on function public.erp_operations_scope(text,boolean) to authenticated;

create table public.erp_operations_check_ins (
  id uuid primary key default gen_random_uuid(),
  project_id text not null default '' check (project_id ~ '^[a-zA-Z0-9_-]{0,180}$'),
  actor_id uuid not null default auth.uid() references auth.users(id),
  actor_name text not null default split_part(coalesce(auth.jwt()->>'email',''), '@', 1),
  checked_in_at timestamptz not null default statement_timestamp(),
  check_in_date date generated always as ((checked_in_at at time zone 'Asia/Jakarta')::date) stored,
  unique (actor_id,project_id,check_in_date)
);
create index erp_operations_check_ins_scope_time on public.erp_operations_check_ins(project_id,checked_in_at desc,id desc);
alter table public.erp_operations_check_ins enable row level security;
revoke all on public.erp_operations_check_ins from public, anon, authenticated;
grant select, insert (project_id) on public.erp_operations_check_ins to authenticated;
create policy operations_check_in_read on public.erp_operations_check_ins for select to authenticated using (
  exists (select 1 from public.erp_ceo where user_id = (select auth.uid()))
  or (actor_id = (select auth.uid()) and public.erp_operations_scope(project_id,false))
);
create policy operations_check_in_add on public.erp_operations_check_ins for insert to authenticated with check (
  actor_id = (select auth.uid()) and public.erp_operations_scope(project_id,false)
);

create table public.erp_operations_meetings (
  id uuid primary key default gen_random_uuid(),
  project_id text not null default '' check (project_id ~ '^[a-zA-Z0-9_-]{0,180}$'),
  meeting_type text not null check (meeting_type in ('internal','external')),
  meeting_date date not null,
  summary text not null check (char_length(btrim(summary)) between 1 and 4000),
  file_name text not null check (char_length(file_name) between 1 and 180),
  file_data text not null check (char_length(file_data) between 4 and 4194304),
  created_at timestamptz not null default now()
);
create index erp_operations_meetings_scope_date on public.erp_operations_meetings(project_id,meeting_date desc,id desc);
alter table public.erp_operations_meetings enable row level security;
revoke all on public.erp_operations_meetings from public, anon, authenticated;
grant select, insert (id,project_id,meeting_type,meeting_date,summary,file_name,file_data)
  on public.erp_operations_meetings to authenticated;
create policy operations_meetings_read on public.erp_operations_meetings for select to authenticated using (
  public.erp_operations_scope(project_id,false)
);
create policy operations_meetings_add on public.erp_operations_meetings for insert to authenticated with check (
  public.erp_operations_scope(project_id,true)
);

commit;
