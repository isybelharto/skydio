begin;

-- The browser may write the temporary key. Only the separately named copy is served.
alter table public.erp_marketing_content
  add column published_key text,
  add constraint erp_marketing_published_key check (
    published_key is null or (object_key is not null and
      published_key ~ ('^' || object_key || '/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'))
  );
grant update (published_key) on public.erp_marketing_content to authenticated;

alter table public.erp_project_files
  add column published_key text,
  add constraint erp_project_published_key check (
    published_key is null or published_key ~ (
      '^erp/project/' || owner_id::text || '/' || project_id || '/' || id::text ||
      '/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
  );
grant update (published_key) on public.erp_project_files to authenticated;

alter table public.erp_operations_meetings
  drop constraint erp_meeting_file_source,
  add constraint erp_meeting_file_source check (
    (file_data is not null and object_key is null) or
    (file_data is null and object_key is not null and
      object_key ~ ('^erp/reports/[a-f0-9-]{36}/' || id::text || '(/[a-f0-9]{64})?$'))
  );
alter policy operations_meeting_storage_owner on public.erp_operations_meetings
  with check (object_key is null or object_key ~ (
    '^erp/reports/' || (select auth.uid())::text || '/' || id::text || '(/[a-f0-9]{64})?$'
  ));

commit;
