begin;

alter table public.erp_marketing_content add column object_key text,
  add constraint erp_marketing_object_key check (object_key = 'erp/marketing/' || id::text);
grant insert (object_key) on public.erp_marketing_content to authenticated;

alter table public.erp_operations_meetings
  alter column file_data drop not null,
  add column object_key text,
  add constraint erp_meeting_file_source check (
    (file_data is not null and object_key is null) or
    (file_data is null and object_key is not null and
      object_key ~ ('^erp/reports/[a-f0-9-]{36}/' || id::text || '$'))
  );
grant insert (object_key) on public.erp_operations_meetings to authenticated;
create policy operations_meeting_storage_owner on public.erp_operations_meetings
as restrictive for insert to authenticated
with check (object_key is null or object_key = 'erp/reports/' || (select auth.uid())::text || '/' || id::text);

create table public.erp_project_files (
  id uuid primary key,
  owner_id uuid not null references public.erp_ceo(user_id),
  uploader_id uuid not null default auth.uid() references auth.users(id),
  project_id text not null check (project_id ~ '^[a-zA-Z0-9_-]{1,180}$'),
  file_name text not null check (char_length(btrim(file_name)) between 1 and 180),
  file_size integer not null check (file_size between 1 and 1000000000),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index erp_project_files_scope on public.erp_project_files(owner_id,project_id,created_at desc,id desc);
alter table public.erp_project_files enable row level security;
revoke all on public.erp_project_files from public, anon, authenticated;
grant select, insert (id,owner_id,project_id,file_name,file_size), update (ready)
  on public.erp_project_files to authenticated;

create policy project_files_read on public.erp_project_files for select to authenticated using (
  not erp_private.project_is_archived(owner_id,project_id)
  and (ready or uploader_id = (select auth.uid()))
  and (owner_id = (select auth.uid()) or public.erp_project_manager_allowed(owner_id,project_id,false))
);
create policy project_files_reserve on public.erp_project_files for insert to authenticated with check (
  not erp_private.project_is_archived(owner_id,project_id)
  and not ready and uploader_id = (select auth.uid())
  and (owner_id = (select auth.uid()) or public.erp_project_manager_allowed(owner_id,project_id,true))
);
create policy project_files_finish on public.erp_project_files for update to authenticated
using (
  not erp_private.project_is_archived(owner_id,project_id)
  and not ready and uploader_id = (select auth.uid())
  and (owner_id = (select auth.uid()) or public.erp_project_manager_allowed(owner_id,project_id,true))
) with check (
  not erp_private.project_is_archived(owner_id,project_id)
  and ready and uploader_id = (select auth.uid())
  and (owner_id = (select auth.uid()) or public.erp_project_manager_allowed(owner_id,project_id,true))
);

commit;
