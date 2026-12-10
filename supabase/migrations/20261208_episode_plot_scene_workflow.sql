-- Extend the existing secure project-studio RPC without changing or deleting stored records.
-- Plot records gain Episode/Act/PIC references; Scene records gain a Plot parent,
-- Scenario/Prompt fields, UUID asset references, and an optional clip.
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.erp_project_studio(text,text,text,jsonb,integer,text)'::regprocedure);
  old_relation text := $old$    if (record_kind='Storyline' and not exists (
      select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Scene','[]'::jsonb)) scene
      where scene->>'id'=saved_record->>'Scene'
    )) or (record_kind='Scene' and not exists (
      select 1 from jsonb_array_elements(coalesce(scope->'units','[]'::jsonb)) unit
      where unit->>'id'=saved_record->>'Episode'
    )) then raise sqlstate 'PT400' using message='Episode atau scene harus berasal dari proyek ini.'; end if;$old$;
  new_relation text := $new$    if (record_kind='Storyline' and (
      (coalesce(saved_record->>'Scene','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Scene','[]'::jsonb)) scene
        where scene->>'id'=saved_record->>'Scene'
      )) or (coalesce(saved_record->>'Episode','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'units','[]'::jsonb)) unit
        where unit->>'id'=saved_record->>'Episode'
      )) or (coalesce(saved_record->>'Scene','')='' and coalesce(saved_record->>'Episode','')='')
    )) or (record_kind='Scene' and (
      not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'units','[]'::jsonb)) unit
        where unit->>'id'=saved_record->>'Episode'
      ) or coalesce(saved_record->>'Plot','')='' or not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Storyline','[]'::jsonb)) plot
        where plot->>'id'=saved_record->>'Plot'
      )
    )) then raise sqlstate 'PT400' using message='Episode dan Plot harus berasal dari proyek ini.'; end if;$new$;
  old_pic text := $old$    if record_kind='Episode' and coalesce(saved_record->>'pic','')<>'' 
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
      ) then raise sqlstate 'PT400' using message='PIC harus dipilih dari anggota tim yang memiliki akses ke proyek ini.'; end if;$old$;
  new_pic text := $new$    if ((record_kind='Episode' and coalesce(saved_record->>'pic','')<>''
          and saved_record->>'pic' is distinct from previous->>'pic')
      or (record_kind='Storyline' and coalesce(saved_record->>'PIC','')<>''
          and saved_record->>'PIC' is distinct from previous->>'PIC'))
      and not (
        exists (
          select 1 from public.erp_project_tasks t
          where t.manager_id=project_owner and t.project_id=project_key
            and t.member_id::text=case when record_kind='Episode' then saved_record->>'pic' else saved_record->>'PIC' end
        ) or exists (
          select 1 from public.pm_team_accounts a
          join public.erp_module_grants g using(manager_id,member_id)
          where a.manager_id=project_owner
            and a.member_id::text=case when record_kind='Episode' then saved_record->>'pic' else saved_record->>'PIC' end
            and g.module='project' and g.project_id=project_key
            and g.expires_on >= (now() at time zone 'Asia/Jakarta')::date
        )
      ) then raise sqlstate 'PT400' using message='PIC harus dipilih dari anggota tim yang memiliki akses ke proyek ini.'; end if;$new$;
  old_story_fields text := $old$when 'Storyline' then array['Kode plot','Scene','Plot','Prompt','Versi aset','Durasi detik','Tag aset','Status video','Retry','Catatan hasil','Transkrip','Video']$old$;
  new_story_fields text := $new$when 'Storyline' then array['Kode plot','Episode','Act','PIC','Scene','Plot','Prompt','Versi aset','Durasi detik','Tag aset','Status video','Retry','Catatan hasil','Transkrip','Video']$new$;
  old_scene_fields text := $old$when 'Scene' then array['Kode scene','Episode','Urutan']$old$;
  new_scene_fields text := $new$when 'Scene' then array['Kode scene','Episode','Plot','Urutan','Judul scene','Timecode','Scenario','Prompt','Aset referensi','Video']$new$;
  old_download text := $old$case when r.key in ('Asset','Storyline','Video Generated','1 Minuted Final')$old$;
  new_download text := $new$case when r.key in ('Asset','Storyline','Scene','Video Generated','1 Minuted Final')$new$;
  old_asset_ref text := $old$elsif (record_kind='Episode' and field in ('Asset Character Sheet','Asset Wardrobe','Asset Environment','Asset Prop & Vehicle','Moodboard','Storyboard','OpenPose','Voice Over','Sound effect','Original Score')
        or record_kind='Asset' and field='Voice Over') then$old$;
  new_asset_ref text := $new$elsif (record_kind='Episode' and field in ('Asset Character Sheet','Asset Wardrobe','Asset Environment','Asset Prop & Vehicle','Moodboard','Storyboard','OpenPose','Voice Over','Sound effect','Original Score')
        or record_kind='Asset' and field='Voice Over'
        or record_kind='Scene' and field='Aset referensi') then$new$;
  old_episode_check text := $old$    if record_kind='Episode' and coalesce(btrim(entry->>'Judul'),'')='' then
      raise sqlstate 'PT400' using message='Judul episode wajib diisi.';
    end if;$old$;
  new_episode_check text := $new$    if record_kind='Episode' and coalesce(btrim(entry->>'Judul'),'')='' then
      raise sqlstate 'PT400' using message='Judul episode wajib diisi.';
    end if;
    if record_kind='Storyline' and (coalesce(btrim(entry->>'Episode'),'')='' or coalesce(btrim(entry->>'PIC'),'')='') then
      raise sqlstate 'PT400' using message='Episode dan PIC wajib dipilih untuk plot.';
    end if;$new$;
  old_asset_check text := $old$    if exists (
      select 1
      from (values
        ('Episode','Asset Character Sheet','Aset Visual Utama','Character Sheet'),$old$;
  new_asset_check text := $new$    if record_kind='Scene' and exists (
      select 1 from jsonb_array_elements_text(coalesce(saved_record->'Aset referensi','[]'::jsonb)) selected(asset_id)
      where not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) asset
        where asset->>'id'=selected.asset_id
      )
    ) then raise sqlstate 'PT400' using message='Aset scene harus dipilih dari arsip proyek ini.'; end if;
    if exists (
      select 1
      from (values
        ('Episode','Asset Character Sheet','Aset Visual Utama','Character Sheet'),$new$;
BEGIN
  IF strpos(definition,old_story_fields)=0 OR strpos(definition,old_scene_fields)=0
     OR strpos(definition,old_download)=0 OR strpos(definition,old_asset_ref)=0
     OR strpos(definition,old_relation)=0 OR strpos(definition,old_pic)=0
     OR strpos(definition,old_episode_check)=0
     OR strpos(definition,old_asset_check)=0 THEN
    RAISE EXCEPTION 'The active project-studio RPC differs from the expected version; no migration changes were applied.';
  END IF;
  definition:=replace(definition,old_story_fields,new_story_fields);
  definition:=replace(definition,old_scene_fields,new_scene_fields);
  definition:=replace(definition,old_download,new_download);
  definition:=replace(definition,old_asset_ref,new_asset_ref);
  definition:=replace(definition,old_relation,new_relation);
  definition:=replace(definition,old_pic,new_pic);
  definition:=replace(definition,old_episode_check,new_episode_check);
  definition:=replace(definition,old_asset_check,new_asset_check);
  IF strpos(definition,new_story_fields)=0 OR strpos(definition,new_scene_fields)=0
     OR strpos(definition,new_relation)=0 THEN
    RAISE EXCEPTION 'The plot/scene RPC migration did not apply all guarded replacements.';
  END IF;
  EXECUTE definition;
END;
$migration$;
