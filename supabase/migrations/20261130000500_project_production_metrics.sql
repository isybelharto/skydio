begin;

create function public.erp_project_production_metrics(project_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with allowed as (
    select a.manager_id
    from public.pm_team_accounts a
    join public.erp_module_grants g using (manager_id,member_id)
    where a.user_id=(select auth.uid()) and now()>=a.starts_at and now()<a.expires_at
      and (select auth.jwt()->'app_metadata'->>'pm_team_member')='true'
      and lower(coalesce((select auth.jwt()->>'email'),'')) not in ('bell@skydio.id','skyadmin@skydio.id')
      and g.module='project' and g.project_role='manager' and g.project_id=project_key
      and g.expires_on>=(now() at time zone 'Asia/Jakarta')::date
  ), source as (
    select p as project, coalesce(prod.payload->'clientProduction'->project_key,'{}'::jsonb) as scope
    from allowed a
    join public.project_studio_documents d on d.owner_id=a.manager_id and d.document='studio'
    cross join lateral jsonb_array_elements(coalesce(d.payload->'clientProjects','[]'::jsonb)) p
    left join public.project_studio_documents prod on prod.owner_id=a.manager_id and prod.document='production'
    where p->>'id'=project_key and p->>'archivedAt' is null
  )
  select jsonb_build_object(
    'project', jsonb_build_object('Format',coalesce(project->'Format',project->'format'),
      'Target unit',project->'Target unit','Menit per unit',project->'Menit per unit'),
    'units', (select coalesce(jsonb_agg(jsonb_build_object(
      'id',u->'id','title',coalesce(u->'title',u->'Episode'),'format',coalesce(u->'format',u->'Format'),
      'stage',coalesce(u->'stage',u->'Tahap'),'status',coalesce(u->'status',u->'Status'),
      'due',coalesce(u->'due',u->'Tenggat'),'pic',coalesce(to_jsonb(m.name),u->'pic',u->'PIC'),
      'lockDate',coalesce(u->'lockDate',u->'Tanggal QC akhir'),'runtime',coalesce(u->'runtime',u->'Durasi lolos QC'))),'[]'::jsonb)
      from jsonb_array_elements(coalesce(scope->'units','[]'::jsonb)) u
      left join lateral (
        select person->>'name' as name
        from allowed a join public.project_studio_documents team on team.owner_id=a.manager_id and team.document='team'
        cross join lateral jsonb_array_elements(team.payload) person
        where person->>'id'=coalesce(u->>'pic',u->>'PIC') limit 1
      ) m on true),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object(
      'format',coalesce(w->'format',w->'Format'),'week',coalesce(w->'week',w->'Awal minggu'),
      'minutes',coalesce(w->'minutes',w->'Target menit'),'units',coalesce(w->'units',w->'Target unit'))),'[]'::jsonb)
      from jsonb_array_elements(coalesce(scope->'plans','[]'::jsonb)) w),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object(
      'unit',i->'unit','status',i->'status','problem',i->'problem')),'[]'::jsonb)
      from jsonb_array_elements(coalesce(scope->'issues','[]'::jsonb)) i)
  )
  from source;
$$;

revoke all on function public.erp_project_production_metrics(text) from public, anon;
grant execute on function public.erp_project_production_metrics(text) to authenticated;

commit;
