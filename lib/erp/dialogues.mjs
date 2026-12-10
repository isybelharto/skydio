import {AuthServiceError} from './auth/supabase.mjs';
const id=value=>typeof value==='string'&&/^[\w-]{1,180}$/.test(value);
const bad=message=>{throw new AuthServiceError(400,message);};
export function cleanDialogueAction(body,project){
 const {operation,id:dialogueId,revision}=body||{};
 if(operation==='create'){
  if(!id(body.sceneId)||!id(body.speakerId)||typeof body.text!=='string'||!body.text.trim()||body.text.length>20000||typeof body.direction!=='string'||body.direction.length>20000||!['Dialog','V.O.','O.S.'].includes(body.voiceType))bad('Pilih Scene, karakter, dan isi dialog.');
  return {operation,entry:{sceneId:body.sceneId,speakerId:body.speakerId,text:body.text.trim(),direction:body.direction.trim(),voiceType:body.voiceType}};
 }
 if(!id(dialogueId)||!Number.isSafeInteger(revision)||revision<1)bad('Dialog atau versi tidak valid.');
 if(operation==='delete')return {operation,entry:{id:dialogueId,revision}};
 if(operation==='review'){
  if(!['Approved','Ditolak'].includes(body.status))bad('Status approval tidak valid.');
  return {operation,entry:{id:dialogueId,revision,status:body.status}};
 }
 if(operation==='comment'){
  if(typeof body.comment!=='string'||!body.comment.trim()||body.comment.trim().length>4000)bad('Isi komentar maksimal 4.000 karakter.');
  return {operation,entry:{id:dialogueId,revision,comment:body.comment.trim()}};
 }
 if(operation==='save'){
  if(!Array.isArray(body.shots)||body.shots.length>120||body.shots.some(v=>!id(v)))bad('Pilihan shot tidak valid.');
  for(const key of ['text','direction'])if(typeof body[key]!=='string'||body[key].length>20000)bad('Isian dialog terlalu panjang.');
  if(!body.text.trim())bad('Teks dialog wajib diisi.');
  if(body.speakerId&&!id(body.speakerId))bad('Karakter tidak valid.');
  return {operation,entry:{id:dialogueId,revision,text:body.text.trim(),direction:body.direction.trim(),speakerId:body.speakerId||null,shotIds:[...new Set(body.shots)]}};
 }
 if(operation==='attach'){
  const f=body.file;
  if(!f||!/^asset-[0-9a-f-]{36}$/i.test(f.key)||f.scope!==project||!['audio/mpeg','audio/mp3'].includes(f.type)||typeof f.name!=='string'||f.name.length>255)bad('Pilih file MP3 dari proyek ini.');
  if(!Number.isFinite(body.duration)||body.duration<=0||body.duration>7200)bad('Durasi audio tidak valid.');
  if(!Number.isSafeInteger(body.size)||body.size<1||body.size>1_000_000_000)bad('Ukuran audio tidak valid.');
  return {operation,entry:{id:dialogueId,revision,file:{key:f.key,scope:project,type:f.type,name:f.name,provider:'cloudeka'},duration:body.duration}};
 }
 bad('Operasi dialog tidak valid.');
}
export function dialoguesService({auth,client,storage},session){
 const rpc=(project,operation,entry={})=>client.request('/rest/v1/rpc/erp_project_dialogues',{method:'POST',token:session.token,body:{project_key:project,operation,entry}});
 async function permit(project,edit=false){if(!id(project))bad('Proyek tidak valid.');await auth.authorize(session,'project',project,edit);}
 return {
  async read(project,scene){await permit(project);if(scene&&!id(scene))bad('Scene tidak valid.');const result=await rpc(project,'read');if(!scene)return result;const selected=result.scenes?.find(row=>row.id===scene);if(!selected)throw new AuthServiceError(404,'Scene tidak ditemukan pada proyek ini.');return {...result,rows:result.rows.filter(row=>row.scene_id===scene),scenes:[selected],episodes:result.episodes.filter(ep=>ep.id===selected.Episode),shotOptions:result.shotOptions.filter(shot=>shot.sceneId===scene),speakers:[]};},
  async write(project,body){const clean=cleanDialogueAction(body,project);await permit(project,['create','save','attach','delete'].includes(clean.operation));if(clean.operation==='attach'){const context=await rpc(project,'read');if(!context.canEdit)throw new AuthServiceError(403,'Perlu izin edit proyek.');await storage.verifyStudioUpload('project-studio/'+context.owner+'/projects/'+project+'/'+clean.entry.file.key,body.size,clean.entry.file.type);}return rpc(project,clean.operation,clean.entry);},
  async media(project,mediaId){await permit(project);if(!id(mediaId))bad('Audio tidak valid.');const data=await rpc(project,'media',{id:mediaId});const f=data.file;const key='project-studio/'+data.owner+'/projects/'+project+'/'+f.key;return {url:storage.previewUrl(key,f.type),downloadUrl:data.canDownload?storage.downloadUrl(key,f.name):null,canDownload:data.canDownload};}
 };
}
