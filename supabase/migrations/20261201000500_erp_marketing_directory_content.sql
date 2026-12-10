begin;

create function public.erp_marketing_scope(scope text, edit_required boolean)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists (select 1 from public.erp_ceo where user_id = (select auth.uid()))
    or exists (
      select 1 from public.erp_module_grants g
      where g.module = 'marketing' and g.project_id in ('', scope)
        and (not edit_required or g.can_edit)
        and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
    )
$$;
revoke all on function public.erp_marketing_scope(text,boolean) from public, anon;
grant execute on function public.erp_marketing_scope(text,boolean) to authenticated;

create table public.erp_marketing_directory (
  id uuid primary key,
  project_id text not null default '' check (project_id ~ '^[a-zA-Z0-9_-]{0,180}$'),
  kind text not null check (kind in ('contact','customer')),
  name text not null check (char_length(btrim(name)) between 1 and 180),
  company text not null default '' check (char_length(company) <= 180),
  role text not null default '' check (char_length(role) <= 100),
  email text not null default '' check (char_length(email) <= 254),
  phone text not null default '' check (char_length(phone) <= 50),
  status text not null check (status in ('Prospek','Aktif','Nonaktif')),
  address text not null default '' check (char_length(address) <= 1000),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index erp_marketing_directory_list on public.erp_marketing_directory(kind,project_id,name,id);
alter table public.erp_marketing_directory enable row level security;
revoke all on public.erp_marketing_directory from public, anon, authenticated;
grant select, insert (id,project_id,kind,name,company,role,email,phone,status,address,notes)
  on public.erp_marketing_directory to authenticated;
create policy marketing_directory_read on public.erp_marketing_directory for select to authenticated using (
  public.erp_marketing_scope(project_id,false)
);
create policy marketing_directory_add on public.erp_marketing_directory for insert to authenticated with check (
  public.erp_marketing_scope(project_id,true)
);

create table public.erp_marketing_content (
  id uuid primary key,
  project_id text not null default '' check (project_id ~ '^[a-zA-Z0-9_-]{0,180}$'),
  created_by uuid not null default auth.uid() references auth.users(id),
  kind text not null check (kind in ('ip','video')),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 2000),
  file_name text not null check (char_length(file_name) between 1 and 180),
  mime_type text not null,
  file_size integer not null check (file_size between 1 and 52428800),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index erp_marketing_content_list on public.erp_marketing_content(project_id,created_at desc,id desc) where ready;
alter table public.erp_marketing_content enable row level security;
revoke all on public.erp_marketing_content from public, anon, authenticated;
grant select, insert (id,project_id,kind,title,description,file_name,mime_type,file_size), update (ready)
  on public.erp_marketing_content to authenticated;
create policy marketing_content_read on public.erp_marketing_content for select to authenticated using (
  public.erp_marketing_scope(project_id,false) and (ready or created_by = (select auth.uid()))
);
create policy marketing_content_reserve on public.erp_marketing_content for insert to authenticated with check (
  not ready and created_by = (select auth.uid()) and public.erp_marketing_scope(project_id,true)
);
create policy marketing_content_finish on public.erp_marketing_content for update to authenticated using (
  not ready and created_by = (select auth.uid()) and public.erp_marketing_scope(project_id,true)
) with check (
  ready and created_by = (select auth.uid()) and public.erp_marketing_scope(project_id,true)
);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('erp-marketing-content','erp-marketing-content',false,52428800,array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain',
  'image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm','application/octet-stream'
]);

create policy marketing_asset_read on storage.objects for select to authenticated using (
  bucket_id = 'erp-marketing-content' and exists (
    select 1 from public.erp_marketing_content c where c.id::text = storage.objects.name
  )
);
create policy marketing_asset_add on storage.objects for insert to authenticated with check (
  bucket_id = 'erp-marketing-content' and exists (
    select 1 from public.erp_marketing_content c where c.id::text = storage.objects.name
      and not c.ready and c.created_by = (select auth.uid()) and public.erp_marketing_scope(c.project_id,true)
  )
);
commit;
