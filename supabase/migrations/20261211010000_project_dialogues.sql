-- Dialogue records use UUID relationships. Existing studio assets/documents remain untouched.
CREATE TABLE IF NOT EXISTS public.project_dialogues (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, project_id text NOT NULL,
 episode_id text NOT NULL, scene_id text NOT NULL, code text NOT NULL, sequence integer NOT NULL CHECK(sequence>0),
 act integer NOT NULL DEFAULT 1, speaker_asset_id uuid, speaker_name text NOT NULL, source_speaker_code text NOT NULL DEFAULT '',
 dialogue_text text NOT NULL CHECK(length(btrim(dialogue_text)) BETWEEN 1 AND 20000), direction text NOT NULL DEFAULT '',
 voice_type text NOT NULL DEFAULT 'Dialog', delivery_segments jsonb NOT NULL DEFAULT '[]', source_line text NOT NULL DEFAULT '',
 source_sha256 text, active_media_id uuid, revision integer NOT NULL DEFAULT 1, comments jsonb NOT NULL DEFAULT '[]',
 created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), archived_at timestamptz,
 UNIQUE(owner_id,project_id,id), UNIQUE(owner_id,project_id,code), UNIQUE(owner_id,project_id,scene_id,sequence)
);
CREATE TABLE IF NOT EXISTS public.project_dialogue_shots (
 owner_id uuid NOT NULL, project_id text NOT NULL, dialogue_id uuid NOT NULL, scene_id text NOT NULL, shot_id text NOT NULL,
 sequence integer NOT NULL DEFAULT 1, start_seconds numeric NOT NULL DEFAULT 0 CHECK(start_seconds>=0),
 PRIMARY KEY(owner_id,project_id,dialogue_id,shot_id),
 FOREIGN KEY(owner_id,project_id,dialogue_id) REFERENCES public.project_dialogues(owner_id,project_id,id)
);
CREATE TABLE IF NOT EXISTS public.project_dialogue_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, project_id text NOT NULL, dialogue_id uuid NOT NULL,
 take integer NOT NULL CHECK(take>0), file jsonb NOT NULL, duration numeric NOT NULL CHECK(duration>0 AND duration<=7200),
 status text NOT NULL DEFAULT 'Menunggu persetujuan' CHECK(status IN ('Menunggu persetujuan','Approved','Ditolak')),
 uploaded_by uuid NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now(), reviewed_by uuid, reviewed_at timestamptz,
 UNIQUE(owner_id,project_id,dialogue_id,take),
 FOREIGN KEY(owner_id,project_id,dialogue_id) REFERENCES public.project_dialogues(owner_id,project_id,id)
);
CREATE INDEX IF NOT EXISTS project_dialogues_episode_idx ON public.project_dialogues(owner_id,project_id,episode_id,scene_id,sequence) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS project_dialogue_shots_shot_idx ON public.project_dialogue_shots(owner_id,project_id,scene_id,shot_id);
CREATE INDEX IF NOT EXISTS project_dialogue_media_dialogue_idx ON public.project_dialogue_media(owner_id,project_id,dialogue_id);
ALTER TABLE public.project_dialogues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_dialogue_shots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_dialogue_media ENABLE ROW LEVEL SECURITY;
-- All access goes through the scoped, authenticated RPC below; direct Data API writes are denied.
REVOKE ALL ON public.project_dialogues,public.project_dialogue_shots,public.project_dialogue_media FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.erp_project_dialogues(project_key text, operation text DEFAULT 'read', entry jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 actor uuid:=(SELECT auth.uid()); owner_key uuid; snap jsonb; rows_json jsonb; d public.project_dialogues; m public.project_dialogue_media;
 scene jsonb; speaker jsonb; sid text; target_id uuid; next_take integer; new_id uuid; ep jsonb; code_value text; seq integer;
BEGIN
 -- Reuse the production authorization path before touching any dialogue records.
 snap:=public.erp_project_studio(project_key=>project_key,operation=>'read');
 SELECT c.user_id INTO owner_key FROM public.erp_ceo c WHERE c.user_id=actor;
 IF owner_key IS NULL THEN
  SELECT a.manager_id INTO owner_key FROM public.pm_team_accounts a JOIN public.erp_module_grants g USING(manager_id,member_id)
   WHERE a.user_id=actor AND now()>=a.starts_at AND now()<a.expires_at AND g.module='project' AND g.project_id=project_key
    AND g.project_role IN ('manager','approver','viewer') AND g.expires_on>=(now() AT TIME ZONE 'Asia/Jakarta')::date;
 END IF;
 IF owner_key IS NULL THEN RAISE SQLSTATE 'PT403' USING message='Akses dialog ditolak.'; END IF;
 IF operation='read' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object(
   'speaker',coalesce((SELECT a->>'Nama aset' FROM jsonb_array_elements(snap#>'{rows,Asset}') a WHERE a->>'id'=r.speaker_asset_id::text),r.speaker_name),
   'speakerCode',(SELECT a->>'Kode' FROM jsonb_array_elements(snap#>'{rows,Asset}') a WHERE a->>'id'=r.speaker_asset_id::text),
   'shots',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.sequence,l.shot_id) FROM public.project_dialogue_shots l WHERE l.owner_id=owner_key AND l.project_id=project_key AND l.dialogue_id=r.id),'[]'),
   'media',coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY f.take DESC) FROM public.project_dialogue_media f WHERE f.owner_id=owner_key AND f.project_id=project_key AND f.dialogue_id=r.id),'[]')
  ) ORDER BY r.code),'[]') INTO rows_json FROM public.project_dialogues r WHERE r.owner_id=owner_key AND r.project_id=project_key AND r.archived_at IS NULL;
  RETURN jsonb_build_object('owner',owner_key,'canEdit',snap->'canEdit','canApprove',snap->'canApprove','canComment',coalesce((snap->>'canApprove')::boolean,false),
   'canDownload',snap->'canDownload','rows',rows_json,'episodes',snap#>'{rows,Episode}','scenes',snap#>'{rows,Scene}',
   'speakers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a->'id','name',a->'Nama aset','code',a->'Kode')),'[]') FROM jsonb_array_elements(snap#>'{rows,Asset}') a WHERE (a->>'Kategori'='Aset Visual Utama' AND a->>'Subkategori'='Character Sheet') OR (a->>'Kategori'='Aset Audio' AND a->>'Subkategori'='Voice Over & Dialogue')),
   'shotOptions',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s->'id','code',s->'code','timecode',s->'timecode','sceneId',r.scene_id)),'[]') FROM public.erp_scene_shots r CROSS JOIN LATERAL jsonb_array_elements(r.payload->'shots') s WHERE r.owner_id=owner_key AND r.project_id=project_key));
 END IF;
 IF jsonb_typeof(entry)<>'object' OR octet_length(entry::text)>100000 THEN RAISE SQLSTATE 'PT400' USING message='Data dialog tidak valid.'; END IF;
 IF operation='media' THEN
  SELECT f.* INTO m FROM public.project_dialogue_media f JOIN public.project_dialogues r ON r.id=f.dialogue_id AND r.owner_id=f.owner_id AND r.project_id=f.project_id
   WHERE f.owner_id=owner_key AND f.project_id=project_key AND f.id=(entry->>'id')::uuid AND r.archived_at IS NULL;
  IF NOT FOUND THEN RAISE SQLSTATE 'PT404' USING message='Audio dialog tidak ditemukan.'; END IF;
  RETURN jsonb_build_object('owner',owner_key,'file',m.file,'canDownload',coalesce((snap->>'canDownload')::boolean,false) AND m.status='Approved'
    AND EXISTS(SELECT 1 FROM public.project_dialogues r WHERE r.id=m.dialogue_id AND r.active_media_id=m.id));
 END IF;
 IF operation IN ('create','save','attach','delete') THEN
  IF NOT coalesce((snap->>'canEdit')::boolean,false) THEN RAISE SQLSTATE 'PT403' USING message='Perlu izin edit proyek.'; END IF;
 ELSIF operation IN ('review','comment') THEN
  IF NOT coalesce((snap->>'canApprove')::boolean,false) THEN RAISE SQLSTATE 'PT403' USING message='Perlu peran Approver atau izin edit proyek.'; END IF;
 ELSE RAISE SQLSTATE 'PT400' USING message='Operasi dialog tidak valid.'; END IF;
 IF operation='create' THEN
  IF (entry-ARRAY['sceneId','speakerId','text','direction','voiceType'])<>'{}' THEN RAISE SQLSTATE 'PT400' USING message='Isian dialog tidak valid.'; END IF;
  SELECT s INTO scene FROM jsonb_array_elements(snap#>'{rows,Scene}') s WHERE s->>'id'=entry->>'sceneId';
  SELECT a INTO speaker FROM jsonb_array_elements(snap#>'{rows,Asset}') a WHERE a->>'id'=entry->>'speakerId' AND ((a->>'Kategori'='Aset Visual Utama' AND a->>'Subkategori'='Character Sheet') OR (a->>'Kategori'='Aset Audio' AND a->>'Subkategori'='Voice Over & Dialogue'));
  IF scene IS NULL OR speaker IS NULL OR length(btrim(entry->>'text')) NOT BETWEEN 1 AND 20000 OR length(coalesce(entry->>'direction',''))>20000 OR coalesce(entry->>'voiceType','') NOT IN ('Dialog','V.O.','O.S.') THEN RAISE SQLSTATE 'PT400' USING message='Pilih Scene, karakter, dan isi dialog.'; END IF;
  SELECT u INTO ep FROM jsonb_array_elements(snap#>'{rows,Episode}') u WHERE u->>'id'=scene->>'Episode';
  IF ep IS NULL THEN RAISE SQLSTATE 'PT400' USING message='Episode tidak ditemukan.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(owner_key::text||project_key||(scene->>'id'),0));
  SELECT coalesce(max(r.sequence),0)+1 INTO seq FROM public.project_dialogues r WHERE r.owner_id=owner_key AND r.project_id=project_key AND r.scene_id=scene->>'id';
  code_value:='EP'||lpad(coalesce(substring(ep->>'title' FROM '([0-9]+)$'),'0'),2,'0')||'-'||substring(scene->>'Kode scene' FROM '(SC[0-9]+)$')||'-D'||lpad(seq::text,3,'0');
  INSERT INTO public.project_dialogues(owner_id,project_id,episode_id,scene_id,code,sequence,speaker_asset_id,speaker_name,source_speaker_code,dialogue_text,direction,voice_type,created_by)
   VALUES(owner_key,project_key,ep->>'id',scene->>'id',code_value,seq,(speaker->>'id')::uuid,speaker->>'Nama aset',speaker->>'Kode',btrim(entry->>'text'),coalesce(entry->>'direction',''),entry->>'voiceType',actor) RETURNING id INTO new_id;
  RETURN jsonb_build_object('id',new_id);
 END IF;
 SELECT r.* INTO d FROM public.project_dialogues r WHERE r.owner_id=owner_key AND r.project_id=project_key AND r.id=(entry->>'id')::uuid AND r.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE SQLSTATE 'PT404' USING message='Dialog tidak ditemukan.'; END IF;
 IF d.revision IS DISTINCT FROM (entry->>'revision')::integer THEN RAISE SQLSTATE 'PT409' USING message='Dialog berubah. Muat ulang sebelum menyimpan.'; END IF;
 IF operation='save' THEN
  IF (entry-ARRAY['id','revision','text','direction','shotIds','speakerId'])<>'{}' OR length(btrim(entry->>'text')) NOT BETWEEN 1 AND 20000 OR length(coalesce(entry->>'direction',''))>20000 OR jsonb_typeof(entry->'shotIds') IS DISTINCT FROM 'array' OR jsonb_array_length(entry->'shotIds')>120 THEN RAISE SQLSTATE 'PT400' USING message='Isian dialog tidak valid.'; END IF;
  speaker:=NULL;
  IF coalesce(entry->>'speakerId','')<>'' THEN
   SELECT a INTO speaker FROM jsonb_array_elements(snap#>'{rows,Asset}') a WHERE a->>'id'=entry->>'speakerId' AND ((a->>'Kategori'='Aset Visual Utama' AND a->>'Subkategori'='Character Sheet') OR (a->>'Kategori'='Aset Audio' AND a->>'Subkategori'='Voice Over & Dialogue'));
   IF speaker IS NULL THEN RAISE SQLSTATE 'PT400' USING message='Karakter harus berasal dari katalog proyek ini.'; END IF;
  END IF;
  FOR sid IN SELECT jsonb_array_elements_text(entry->'shotIds') LOOP
   IF NOT EXISTS(SELECT 1 FROM public.erp_scene_shots r CROSS JOIN LATERAL jsonb_array_elements(r.payload->'shots') s WHERE r.owner_id=owner_key AND r.project_id=project_key AND r.scene_id=d.scene_id AND s->>'id'=sid) THEN RAISE SQLSTATE 'PT400' USING message='Shot harus berasal dari Scene dialog ini.'; END IF;
  END LOOP;
  DELETE FROM public.project_dialogue_shots l WHERE l.owner_id=owner_key AND l.project_id=project_key AND l.dialogue_id=d.id;
  INSERT INTO public.project_dialogue_shots(owner_id,project_id,dialogue_id,scene_id,shot_id,sequence)
   SELECT owner_key,project_key,d.id,d.scene_id,t.value,t.ordinal::int FROM jsonb_array_elements_text(entry->'shotIds') WITH ORDINALITY t(value,ordinal);
  IF d.dialogue_text IS DISTINCT FROM btrim(entry->>'text') OR d.direction IS DISTINCT FROM coalesce(entry->>'direction','') OR (speaker IS NOT NULL AND d.speaker_asset_id IS DISTINCT FROM (speaker->>'id')::uuid) THEN
   UPDATE public.project_dialogue_media f SET status='Menunggu persetujuan',reviewed_by=NULL,reviewed_at=NULL WHERE f.dialogue_id=d.id AND f.owner_id=owner_key AND f.project_id=project_key;
  END IF;
  UPDATE public.project_dialogues r SET dialogue_text=btrim(entry->>'text'),direction=coalesce(entry->>'direction',''),speaker_asset_id=coalesce((speaker->>'id')::uuid,r.speaker_asset_id),speaker_name=coalesce(speaker->>'Nama aset',r.speaker_name),delivery_segments=CASE WHEN d.dialogue_text=btrim(entry->>'text') AND d.direction=coalesce(entry->>'direction','') THEN r.delivery_segments ELSE '[]' END,revision=r.revision+1,updated_at=now() WHERE r.id=d.id;
 ELSIF operation='attach' THEN
  IF (entry-ARRAY['id','revision','file','duration'])<>'{}' OR jsonb_typeof(entry->'file') IS DISTINCT FROM 'object'
   OR ((entry->'file')-ARRAY['key','scope','name','type','provider'])<>'{}' OR coalesce(entry#>>'{file,key}','') !~ '^asset-[0-9a-f-]{36}$'
   OR entry#>>'{file,scope}' IS DISTINCT FROM project_key OR coalesce(entry#>>'{file,type}','') NOT IN ('audio/mpeg','audio/mp3') OR entry#>>'{file,provider}' IS DISTINCT FROM 'cloudeka'
   OR length(coalesce(entry#>>'{file,name}','')) NOT BETWEEN 1 AND 255 OR (entry->>'duration')::numeric NOT BETWEEN 0.001 AND 7200 THEN RAISE SQLSTATE 'PT400' USING message='Audio MP3 tidak valid.'; END IF;
  SELECT coalesce(max(f.take),0)+1 INTO next_take FROM public.project_dialogue_media f WHERE f.owner_id=owner_key AND f.project_id=project_key AND f.dialogue_id=d.id;
  INSERT INTO public.project_dialogue_media(owner_id,project_id,dialogue_id,take,file,duration,uploaded_by) VALUES(owner_key,project_key,d.id,next_take,entry->'file',(entry->>'duration')::numeric,actor) RETURNING id INTO new_id;
  UPDATE public.project_dialogues r SET active_media_id=new_id,revision=r.revision+1,updated_at=now() WHERE r.id=d.id;
 ELSIF operation='review' THEN
  IF (entry-ARRAY['id','revision','status'])<>'{}' OR coalesce(entry->>'status','') NOT IN ('Approved','Ditolak') OR d.active_media_id IS NULL THEN RAISE SQLSTATE 'PT400' USING message='Pilih dialog yang sudah memiliki MP3.'; END IF;
  UPDATE public.project_dialogue_media f SET status=entry->>'status',reviewed_by=actor,reviewed_at=now() WHERE f.id=d.active_media_id AND f.dialogue_id=d.id;
  UPDATE public.project_dialogues r SET revision=r.revision+1,updated_at=now() WHERE r.id=d.id;
 ELSIF operation='comment' THEN
  IF (entry-ARRAY['id','revision','comment'])<>'{}' OR jsonb_typeof(entry->'comment') IS DISTINCT FROM 'string' OR length(btrim(entry->>'comment')) NOT BETWEEN 1 AND 4000 THEN RAISE SQLSTATE 'PT400' USING message='Komentar tidak valid.'; END IF;
  UPDATE public.project_dialogues r SET comments=r.comments||jsonb_build_array(jsonb_build_object('author',actor,'at',now(),'text',btrim(entry->>'comment'))),revision=r.revision+1,updated_at=now() WHERE r.id=d.id;
 ELSIF operation='delete' THEN
  IF (entry-ARRAY['id','revision'])<>'{}' THEN RAISE SQLSTATE 'PT400' USING message='Permintaan tidak valid.'; END IF;
  UPDATE public.project_dialogues r SET archived_at=now(),revision=r.revision+1,updated_at=now() WHERE r.id=d.id;
 END IF;
 RETURN jsonb_build_object('id',d.id);
END $function$;
REVOKE ALL ON FUNCTION public.erp_project_dialogues(text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.erp_project_dialogues(text,text,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
