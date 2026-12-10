begin;

create or replace function public.erp_project_studio(
  project_key text, operation text, record_kind text default null,
  entry jsonb default null, expected_revision integer default null, media_key text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  project_owner uuid;
  may_edit boolean;
  project jsonb;
  production jsonb;
  scope jsonb;
  records jsonb;
  previous jsonb;
  saved_record jsonb;
  media jsonb;
  field text;
  allowed_fields text[];
  revision_number integer;
  episode_number text;
begin
  if actor is null or project_key is null or project_key !~ '^[a-zA-Z0-9_-]{1,180}$'
     or coalesce(lower((select auth.jwt()->>'email')),'')='skyadmin@skydio.id' then
    raise sqlstate 'PT403' using message='Akses Studio ditolak.';
  end if;

  select c.user_id,true into project_owner,may_edit from public.erp_ceo c where c.user_id=actor;
  if project_owner is null and (select auth.jwt()->'app_metadata'->>'pm_team_member')='true' then
    select a.manager_id,g.can_edit into project_owner,may_edit
    from public.pm_team_accounts a join public.erp_module_grants g using(manager_id,member_id)
    where a.user_id=actor and now()>=a.starts_at and now()<a.expires_at
      and g.module='project' and g.project_id=project_key and g.project_role='manager'
      and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date;
  end if;
  if project_owner is null then raise sqlstate 'PT403' using message='Akses Studio ditolak.'; end if;

  if operation in ('save','delete') and may_edit then
    perform 1 from public.project_studio_documents d
      where d.owner_id=project_owner and d.document='studio' for share;
  end if;
  select p into project from public.project_studio_documents d
    cross join lateral jsonb_array_elements(coalesce(d.payload->'clientProjects','[]'::jsonb)) p
    where d.owner_id=project_owner and d.document='studio' and p->>'id'=project_key and p->>'archivedAt' is null;
  if project is null then raise sqlstate 'PT404' using message='Proyek tidak ditemukan.'; end if;

  if operation='authorize-upload' then
    if not may_edit then raise sqlstate 'PT403' using message='Perlu izin edit proyek.'; end if;
    return jsonb_build_object('owner',project_owner);
  end if;
  select d.payload,d.revision into production,revision_number from public.project_studio_documents d
    where d.owner_id=project_owner and d.document='production';
  production:=coalesce(production,'{}'::jsonb);
  scope:=coalesce(production->'clientProduction'->project_key,'{}'::jsonb);

  if operation='read' then
    return jsonb_build_object('project',jsonb_build_object('name',project->'name','format',coalesce(project->'Format',project->'format')),
      'revision',coalesce(revision_number,0),'canEdit',may_edit,
      'rows',jsonb_build_object('Episode',coalesce(scope->'units','[]'::jsonb),
        'Scene',coalesce(scope->'registers'->'Scene','[]'::jsonb),
        'Asset',coalesce(scope->'registers'->'Asset','[]'::jsonb),
        'Storyline',coalesce(scope->'registers'->'Storyline','[]'::jsonb),
        'Video Generated',coalesce(scope->'registers'->'Video Generated','[]'::jsonb),
        '1 Minuted Final',coalesce(scope->'registers'->'1 Minuted Final','[]'::jsonb)));
  end if;

  if operation='authorize-download' then
    select v.value into media
    from jsonb_each(coalesce(scope->'registers','{}'::jsonb)) r
    cross join lateral jsonb_array_elements(case when r.key in ('Asset','Storyline','Video Generated','1 Minuted Final')
      then r.value else '[]'::jsonb end) item
    cross join lateral jsonb_each(item) v
    where v.key in ('Media','Sampul','Video','Ekspor') and v.value->>'key'=media_key
      and (v.value->>'scope' is null or v.value->>'scope'=project_key)
    limit 1;
    if media is null then raise sqlstate 'PT404' using message='Media proyek tidak ditemukan.'; end if;
    return jsonb_build_object('owner',project_owner,'scoped',media->>'scope' is not null);
  end if;

  if not may_edit then raise sqlstate 'PT403' using message='Perlu izin edit proyek.'; end if;
  if operation is null or operation not in ('save','delete') or jsonb_typeof(entry) is distinct from 'object'
    or coalesce(entry->>'id','') !~ '^[a-zA-Z0-9_-]{1,180}$' or octet_length(entry::text)>180000 then
    raise sqlstate 'PT400' using message='Catatan Studio tidak valid.';
  end if;
  if expected_revision is distinct from coalesce(revision_number,0) then
    raise sqlstate 'PT409' using message='Data produksi berubah. Muat ulang dan coba lagi.';
  end if;

  allowed_fields:=case record_kind
    when 'Asset' then array['Nama aset','Kategori','Subkategori','Versi','Wajib','Asset lock','Media','Sampul','Catatan','Transkrip']
    when 'Storyline' then array['Kode plot','Scene','Plot','Prompt','Versi aset','Durasi detik','Tag aset','Status video','Retry','Catatan hasil','Transkrip','Video']
    when 'Video Generated' then array['Nama klip','Plot sumber','Versi','Snapshot prompt','Video','QC','Kategori isu','Timecode','Alasan review','Reviewer','Catatan','Transkrip']
    when '1 Minuted Final' then array['Judul potongan','Episode','Versi klip sumber','Urutan','Versi','Durasi aktual (detik)','Rasio','Ekspor','Sampul','QC','Catatan reviewer','Catatan','Transkrip']
    when 'Episode' then array['title','Judul','format','batch','pic','stage','status','start','due','shots','keyframes','acceptedClips','keyframeRetries','clipRetries','runtime','lockDate','ratio','loudness','subtitles','thumbnail','releaseDate','Asset Visual','Asset Wardrobe','Asset']
    when 'Scene' then array['Kode scene','Episode','Urutan']
  end;
  if allowed_fields is null then raise sqlstate 'PT400' using message='Bagian Studio tidak valid.'; end if;
  records:=coalesce(case when record_kind='Episode' then scope->'units' else scope->'registers'->record_kind end,'[]'::jsonb);
  select value into previous from jsonb_array_elements(records) where value->>'id'=entry->>'id';
  if record_kind='Episode' and operation='save' and previous is null then
    select (coalesce(max(substring(trim(unit.record->>'title') from '([0-9]+)$')::numeric),0)+1)::text
      into episode_number
      from jsonb_array_elements(records) as unit(record)
      where trim(coalesce(unit.record->>'title','')) ~ '[0-9]+$';
    entry:=entry||jsonb_build_object('title',coalesce(episode_number,'1'));
  end if;
  if operation='delete' then
    if record_kind in ('Episode','Scene') then raise sqlstate 'PT400' using message='Hapus data ini dari alur pengelolaan proyek.'; end if;
  else
    if jsonb_typeof(entry->(allowed_fields[1])) is distinct from 'string' or btrim(entry->>(allowed_fields[1]))='' then
      raise sqlstate 'PT400' using message='Isi judul atau kode catatan.';
    end if;
    if record_kind='Episode' and coalesce(btrim(entry->>'Judul'),'')='' then
      raise sqlstate 'PT400' using message='Judul episode wajib diisi.';
    end if;
    saved_record:=coalesce(previous,'{}'::jsonb)||jsonb_build_object('id',entry->>'id');
    foreach field in array allowed_fields loop
      if not (entry ? field) then continue; end if;
      media:=entry->field;
      if field in ('Media','Sampul','Video','Ekspor') then
        if media='null'::jsonb then
          saved_record:=saved_record-field;
          continue;
        end if;
        if media is distinct from previous->field then
          if jsonb_typeof(media) is distinct from 'object' or coalesce(media->>'scope','')<>project_key
             or coalesce(media->>'key','') !~ '^asset-[0-9a-f-]{36}$'
             or coalesce(length(media->>'name'),0) not between 1 and 255 then
            raise sqlstate 'PT400' using message='Media harus berasal dari proyek ini.';
          end if;
          media:=jsonb_build_object('key',media->>'key','scope',project_key,'name',media->>'name','type',left(media->>'type',100),'provider','cloudeka');
        end if;
      elsif jsonb_typeof(media) not in ('string','number','boolean','null') or octet_length(media::text)>81000 then
        raise sqlstate 'PT400' using message='Nilai isian tidak valid.';
      end if;
      saved_record:=saved_record||jsonb_build_object(field,media);
    end loop;
    if record_kind='Episode' and (
      (coalesce(saved_record->>'Asset Visual','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
        where asset.value->>'id'=saved_record->>'Asset Visual'
          and asset.value->>'Kategori'='Aset Visual Utama'
          and coalesce(asset.value->>'Subkategori','')<>'Wardrobe / Costume Sheet'
      )) or
      (coalesce(saved_record->>'Asset Wardrobe','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
        where asset.value->>'id'=saved_record->>'Asset Wardrobe'
          and asset.value->>'Subkategori'='Wardrobe / Costume Sheet'
      )) or
      (coalesce(saved_record->>'Asset','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
        where asset.value->>'id'=saved_record->>'Asset'
      ))
    ) then raise sqlstate 'PT400' using message='Aset harus dipilih dari arsip aset proyek sesuai kategorinya.'; end if;
    if (record_kind='Storyline' and not exists (
      select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Scene','[]'::jsonb)) scene
      where scene->>'id'=saved_record->>'Scene'
    )) or (record_kind='Scene' and not exists (
      select 1 from jsonb_array_elements(coalesce(scope->'units','[]'::jsonb)) unit
      where unit->>'id'=saved_record->>'Episode'
    )) then raise sqlstate 'PT400' using message='Episode atau scene harus berasal dari proyek ini.'; end if;
    field:=case record_kind when 'Asset' then 'Media' when 'Video Generated' then 'Video' when '1 Minuted Final' then 'Ekspor' end;
    if field is not null and coalesce(saved_record->field->>'key','')='' then
      raise sqlstate 'PT400' using message='Unggah media terlebih dahulu.';
    end if;
  end if;

  select coalesce(jsonb_agg(case when value->>'id'=entry->>'id' then saved_record else value end order by ordinal)
    filter(where operation<>'delete' or value->>'id'<>entry->>'id'),'[]'::jsonb) into records
    from jsonb_array_elements(records) with ordinality as r(value,ordinal);
  if operation='save' and previous is null then records:=records||jsonb_build_array(saved_record); end if;
  if record_kind='Episode' then
    scope:=scope||jsonb_build_object('units',records);
  else
    scope:=scope||jsonb_build_object('registers',coalesce(scope->'registers','{}'::jsonb)||jsonb_build_object(record_kind,records));
  end if;
  production:=production||jsonb_build_object('clientProduction',coalesce(production->'clientProduction','{}'::jsonb)||jsonb_build_object(project_key,scope));
  if revision_number is null then
    insert into public.project_studio_documents (owner_id,document,payload) values (project_owner,'production',production)
      on conflict do nothing;
  else
    update public.project_studio_documents d set payload=production,revision=d.revision+1
      where d.owner_id=project_owner and d.document='production' and d.revision=expected_revision;
  end if;
  if not found then raise sqlstate 'PT409' using message='Data produksi berubah. Muat ulang dan coba lagi.'; end if;
  return jsonb_build_object('id',entry->>'id');
end;
$$;

revoke all on function public.erp_project_studio(text,text,text,jsonb,integer,text) from public,anon;
grant execute on function public.erp_project_studio(text,text,text,jsonb,integer,text) to authenticated;

commit;
