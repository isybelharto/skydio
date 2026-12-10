do $migration$
declare
  definition text;
  old_fields text := $old$when 'Episode' then array['title','Judul','format','batch','pic','stage','status','start','due','shots','keyframes','acceptedClips','keyframeRetries','clipRetries','runtime','lockDate','ratio','loudness','subtitles','thumbnail','releaseDate','Asset Visual','Asset Wardrobe','Asset']$old$;
  new_fields text := $new$when 'Episode' then array['title','Judul','format','batch','pic','stage','status','start','due','shots','keyframes','acceptedClips','keyframeRetries','clipRetries','runtime','lockDate','ratio','loudness','subtitles','thumbnail','releaseDate','Premis / logline','Sinopsis','Asset Character Sheet','Asset Wardrobe','Asset Environment','Asset Prop & Vehicle','Moodboard','Storyboard','OpenPose','Voice Over','Sound effect','Original Score','Asset Visual','Asset']$new$;
  anchor text := $anchor$    field:=case record_kind when 'Asset' then 'Media' when 'Video Generated' then 'Video' when '1 Minuted Final' then 'Ekspor' end;$anchor$;
  validation text := $validation$    if record_kind='Episode' and exists (
      select 1
      from (values
        ('Asset Character Sheet','Aset Visual Utama','Character Sheet'),
        ('Asset Wardrobe','Aset Visual Utama','Wardrobe / Costume Sheet'),
        ('Asset Environment','Aset Visual Utama','Environment / Location Concept'),
        ('Asset Prop & Vehicle','Aset Visual Utama','Prop & Vehicle Sheet'),
        ('Moodboard','Aset Visual Utama','Style Reference / Moodboard'),
        ('Storyboard','Aset Perencanaan Adegan','Storyboard / Keyframe Images'),
        ('OpenPose','Aset Perencanaan Adegan','Depth Maps / Pose Skeletons (OpenPose)'),
        ('Voice Over','Aset Audio','Voice Over & Dialogue'),
        ('Sound effect','Aset Audio','Sound Effects (SFX)'),
        ('Original Score','Aset Audio','Original Score / BGM')
      ) as refs(field,category,subcategory)
      where coalesce(saved_record->>refs.field,'')<>''
        and not exists (
          select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
          where asset.value->>'id'=saved_record->>refs.field
            and asset.value->>'Kategori'=refs.category
            and asset.value->>'Subkategori'=refs.subcategory
        )
    ) then raise sqlstate 'PT400' using message='Aset episode harus dipilih dari arsip proyek dengan jenis yang sesuai.'; end if;
    if record_kind='Episode' and coalesce(saved_record->>'pic','')<>''
      and saved_record->>'pic' is distinct from previous->>'pic'
      and not (
        exists (
          select 1 from public.erp_project_tasks t
          where t.manager_id=project_owner and t.project_id=project_key
            and t.member_id::text=saved_record->>'pic'
        ) or exists (
          select 1 from public.pm_team_accounts a
          join public.erp_module_grants g using(manager_id,member_id)
          where a.manager_id=project_owner and a.member_id::text=saved_record->>'pic'
            and g.module='project' and g.project_id=project_key
            and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
        )
      ) then raise sqlstate 'PT400' using message='PIC harus dipilih dari anggota tim yang memiliki akses ke proyek ini.'; end if;
$validation$;
begin
  select pg_get_functiondef('public.erp_project_studio(text,text,text,jsonb,integer,text)'::regprocedure) into definition;
  if position(old_fields in definition)=0 then
    raise exception 'Episode field allowlist anchor not found; migration stopped safely.';
  end if;
  if position(anchor in definition)=0 then
    raise exception 'Validation insertion anchor not found; migration stopped safely.';
  end if;
  definition:=replace(definition,old_fields,new_fields);
  definition:=replace(definition,anchor,validation||anchor);
  execute definition;
end
$migration$;
