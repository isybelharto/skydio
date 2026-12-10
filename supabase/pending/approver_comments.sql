BEGIN;
SET LOCAL lock_timeout='5s';
-- Narrow append-only comment operation. Existing CRUD, upload and download guards remain unchanged.
DO $migration$
DECLARE definition text;
 anchor text := $anchor$  if operation='review' then$anchor$;
 branch text := $branch$  if operation='comment' then
    if not may_approve then raise sqlstate 'PT403' using message='Perlu peran Approver atau izin edit proyek.'; end if;
    if record_kind is distinct from 'Asset' or jsonb_typeof(entry) is distinct from 'object'
      or (entry-ARRAY['id','comment'])<>'{}'::jsonb
      or coalesce(entry->>'id','') !~ '^[a-zA-Z0-9_-]{1,180}$'
      or jsonb_typeof(entry->'comment') is distinct from 'string'
      or length(btrim(entry->>'comment')) not between 1 and 4000 then
      raise sqlstate 'PT400' using message='Komentar aset tidak valid.';
    end if;
    select doc.payload,doc.revision into production,revision_number from public.project_studio_documents doc
      where doc.owner_id=project_owner and doc.document='production' for update;
    if expected_revision is distinct from revision_number then raise sqlstate 'PT409' using message='Data produksi berubah. Muat ulang dan coba lagi.'; end if;
    records:=production#>ARRAY['clientProduction',project_key,'registers','Asset'];
    select a into previous from jsonb_array_elements(records) a where a->>'id'=entry->>'id';
    if previous is null then raise sqlstate 'PT404' using message='Aset tidak ditemukan.'; end if;
    field:=concat_ws(E'\n\n',nullif(btrim(previous->>'Catatan'),''),
      '['||to_char(now() at time zone 'Asia/Jakarta','DD Mon YYYY HH24:MI')||' WIB · '||actor::text||'] '||btrim(entry->>'comment'));
    if length(field)>20000 then raise sqlstate 'PT400' using message='Riwayat komentar sudah mencapai batas.'; end if;
    select jsonb_agg(case when a->>'id'=entry->>'id' then jsonb_set(a,'{Catatan}',to_jsonb(field)) else a end order by ordinal)
      into records from jsonb_array_elements(records) with ordinality orig(a,ordinal);
    update public.project_studio_documents doc set payload=jsonb_set(production,ARRAY['clientProduction',project_key,'registers','Asset'],records),revision=doc.revision+1
      where doc.owner_id=project_owner and doc.document='production';
    return jsonb_build_object('id',entry->>'id');
  end if;

$branch$;
BEGIN
 definition:=pg_get_functiondef('public.erp_project_studio(text,text,text,jsonb,integer,text)'::regprocedure);
 IF position('if operation=''comment'' then' in definition)>0 THEN RETURN; END IF;
 IF position(anchor in definition)=0 OR position($s$'canApprove',may_approve,$s$ in definition)=0
 OR position($s$operation in ('save','delete','review')$s$ in definition)=0 THEN
   RAISE EXCEPTION 'Unexpected ERP function version; no change applied.';
 END IF;
 definition:=replace(definition,anchor,branch||anchor);
 definition:=replace(definition,$s$'canApprove',may_approve,$s$,$s$'canApprove',may_approve,'canComment',may_approve,$s$);
 definition:=replace(definition,$s$operation in ('save','delete','review')$s$,$s$operation in ('save','delete','review','comment')$s$);
 EXECUTE definition;
END $migration$;

DO $verify$
DECLARE d text:=pg_get_functiondef('public.erp_project_studio(text,text,text,jsonb,integer,text)'::regprocedure);
BEGIN
 IF position('if operation=''comment'' then' in d)=0
 OR position($s$'canComment',may_approve$s$ in d)=0
 OR position($s$entry-ARRAY['id','comment']$s$ in d)=0
 OR position('Peran ini tidak memiliki izin unduh.' in d)=0 THEN
  RAISE EXCEPTION 'Verification failed; transaction aborted';
 END IF;
END $verify$;
COMMIT;
SELECT 'Komentar Approver aktif' AS hasil;
