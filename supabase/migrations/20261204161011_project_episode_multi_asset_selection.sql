do $migration$
declare
  definition text;
  old_asset_fields text := $old$when 'Asset' then array['Nama aset','Kategori','Subkategori','Versi','Wajib','Asset lock','Media','Sampul','Catatan','Transkrip']$old$;
  new_asset_fields text := $new$when 'Asset' then array['Nama aset','Kategori','Subkategori','Versi','Wajib','Asset lock','Media','Sampul','Profile Character','Prompt Character','Voice Over','Catatan','Transkrip']$new$;
  old_multi_field_check text := $old$      elsif jsonb_typeof(media) not in ('string','number','boolean','null') or octet_length(media::text)>81000 then
        raise sqlstate 'PT400' using message='Nilai isian tidak valid.';$old$;
  new_multi_field_check text := $new$      elsif (record_kind='Episode' and field in ('Asset Character Sheet','Asset Wardrobe','Asset Environment','Asset Prop & Vehicle','Moodboard','Storyboard','OpenPose','Voice Over','Sound effect','Original Score')
        or record_kind='Asset' and field='Voice Over') then
        if jsonb_typeof(media) not in ('string','array','null')
          or (jsonb_typeof(media)='array' and exists (
            select 1 from jsonb_array_elements(media) as selected(value)
            where jsonb_typeof(selected.value) is distinct from 'string'
          ))
          or octet_length(media::text)>81000 then
          raise sqlstate 'PT400' using message='Pilihan aset tidak valid.';
        end if;
      elsif jsonb_typeof(media) not in ('string','number','boolean','null') or octet_length(media::text)>81000 then
        raise sqlstate 'PT400' using message='Nilai isian tidak valid.';$new$;
  old_wardrobe_check text := $old$      (coalesce(saved_record->>'Asset Wardrobe','')<>'' and not exists (
        select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
        where asset.value->>'id'=saved_record->>'Asset Wardrobe'
          and asset.value->>'Subkategori'='Wardrobe / Costume Sheet'
      )) or
$old$;
  old_asset_reference_validation text := $old$    if record_kind='Episode' and exists (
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
$old$;
  new_asset_reference_validation text := $new$    if exists (
      select 1
      from (values
        ('Episode','Asset Character Sheet','Aset Visual Utama','Character Sheet'),
        ('Episode','Asset Wardrobe','Aset Visual Utama','Wardrobe / Costume Sheet'),
        ('Episode','Asset Environment','Aset Visual Utama','Environment / Location Concept'),
        ('Episode','Asset Prop & Vehicle','Aset Visual Utama','Prop & Vehicle Sheet'),
        ('Episode','Moodboard','Aset Visual Utama','Style Reference / Moodboard'),
        ('Episode','Storyboard','Aset Perencanaan Adegan','Storyboard / Keyframe Images'),
        ('Episode','OpenPose','Aset Perencanaan Adegan','Depth Maps / Pose Skeletons (OpenPose)'),
        ('Episode','Voice Over','Aset Audio','Voice Over & Dialogue'),
        ('Episode','Sound effect','Aset Audio','Sound Effects (SFX)'),
        ('Episode','Original Score','Aset Audio','Original Score / BGM'),
        ('Asset','Voice Over','Aset Audio','Voice Over & Dialogue')
      ) as refs(owner,field,category,subcategory)
      cross join lateral jsonb_array_elements_text(
        case jsonb_typeof(saved_record->refs.field)
          when 'array' then saved_record->refs.field
          when 'string' then jsonb_build_array(saved_record->>refs.field)
          else '[]'::jsonb
        end
      ) as selected(asset_id)
      where record_kind=refs.owner
        and not exists (
          select 1 from jsonb_array_elements(coalesce(scope->'registers'->'Asset','[]'::jsonb)) as asset(value)
          where asset.value->>'id'=selected.asset_id
            and asset.value->>'Kategori'=refs.category
            and asset.value->>'Subkategori'=refs.subcategory
        )
    ) then raise sqlstate 'PT400' using message='Aset harus dipilih dari arsip proyek dengan jenis yang sesuai.'; end if;
$new$;
begin
  select pg_get_functiondef('public.erp_project_studio(text,text,text,jsonb,integer,text)'::regprocedure) into definition;
  if position(old_asset_fields in definition)=0 then raise exception 'Asset allowlist anchor not found.'; end if;
  if position(old_multi_field_check in definition)=0 then raise exception 'Scalar validation anchor not found.'; end if;
  if position(old_wardrobe_check in definition)=0 then raise exception 'Wardrobe validation anchor not found.'; end if;
  if position(old_asset_reference_validation in definition)=0 then raise exception 'Asset reference validation anchor not found.'; end if;
  definition:=replace(definition,old_asset_fields,new_asset_fields);
  definition:=replace(definition,old_multi_field_check,new_multi_field_check);
  definition:=replace(definition,old_wardrobe_check,'');
  definition:=replace(definition,old_asset_reference_validation,new_asset_reference_validation);
  execute definition;
end
$migration$;
