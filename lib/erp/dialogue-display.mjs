export const episodeLabel=ep=>`EP${String(ep?.title||ep?.Episode||'').padStart(2,'0')} · ${ep?.Judul||ep?.title||'Episode'}`;
export function activeAudio(row){return row.media?.find(media=>media.id===row.active_media_id)||null;}
export function filterDialogues(rows,{query='',episode='',scene='',speaker='',status=''}={}){
 const term=query.trim().toLocaleLowerCase('id');return rows.filter(row=>{
  const media=activeAudio(row),state=media?.status||'Belum diunggah';
  return (!episode||row.episode_id===episode)&&(!scene||row.scene_id===scene)&&(!speaker||row.speaker_name===speaker)&&(!status||state===status)&&`${row.code} ${row.speaker} ${row.speakerCode||''} ${row.source_speaker_code} ${row.dialogue_text} ${row.direction}`.toLocaleLowerCase('id').includes(term);
 }).sort((a,b)=>a.code.localeCompare(b.code,'id',{numeric:true}));
}
export function dialoguePage(rows,page=1){const pages=Math.max(1,Math.ceil(rows.length/15)),current=Math.min(Math.max(1,page),pages);return {rows:rows.slice((current-1)*15,current*15),page:current,pages,total:rows.length,start:rows.length?(current-1)*15+1:0,end:Math.min(current*15,rows.length)};}
export function dialogueBricks(rows=[]){return rows.map(row=>({id:row.id,code:row.code,name:row.speaker+' · '+row.dialogue_text,category:'Aset Audio',type:'Voice Over & Dialogue',approval:activeAudio(row)?.status||'Menunggu persetujuan',uploaded:!!activeAudio(row)?.file?.key}));}
export function dialoguesForShot(rows,sceneId,shotId){const scoped=rows.filter(row=>row.scene_id===sceneId);return {linked:scoped.filter(row=>row.shots.some(link=>link.shot_id===shotId)),available:scoped.filter(row=>!row.shots.some(link=>link.shot_id===shotId))};}
export function dialogueAudioPrompt(row){
 const segments=Array.isArray(row.delivery_segments)?row.delivery_segments:[];
 const spoken=segments.map(segment=>segment.text?.trim()).filter(Boolean).join(' ');
 const same=spoken.replace(/\s+/g,' ').trim()===row.dialogue_text.replace(/\s+/g,' ').trim();
 const script=segments.length&&same?segments.map(segment=>`[${segment.cue}]${segment.text?' '+segment.text:''}`).join('\n'):`${row.direction?'['+row.direction+'] ':''}${row.dialogue_text}`;
 return [`Dialog: ${row.code}`,`Voice: ${row.speaker||row.speaker_name}${row.speakerCode?' ['+row.speakerCode+']':''}`,`Mode: ${row.voice_type||'Dialog'}`,'',script].join('\n');
}
export function linkDialogueToShot(row,sceneId,shotId){if(row.scene_id!==sceneId||!shotId)throw Error('Dialog dan Shot harus berasal dari Scene yang sama.');return {operation:'save',id:row.id,revision:row.revision,text:row.dialogue_text,direction:row.direction,speakerId:row.speaker_asset_id||null,shots:[...new Set([...row.shots.map(link=>link.shot_id),shotId])]};}
