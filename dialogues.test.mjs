import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanDialogueAction,dialoguesService} from './lib/erp/dialogues.mjs';
import {filterDialogues,dialoguePage,dialogueBricks,dialogueAudioPrompt,dialoguesForShot,linkDialogueToShot} from './lib/erp/dialogue-display.mjs';
import {brickGroups,brickTotals} from './lib/erp/project-brick.mjs';
const project='2a37491b-7488-4bbc-9362-ca63cd4f2cfe',id='2afca2d1-2687-4ef8-a05a-947e1c374289';
test('audio must be an MP3 scoped to the current project with size and duration',()=>{
 const body={operation:'attach',id,revision:1,size:100,duration:4,file:{key:'asset-'+id,scope:project,type:'audio/mpeg',name:'dialog.mp3'}};
 assert.equal(cleanDialogueAction(body,project).entry.file.provider,'cloudeka');
 for(const invalid of [{...body,file:{...body.file,scope:'other'}},{...body,file:{...body.file,type:'video/mp4'}},{...body,duration:Infinity},{...body,size:0}])assert.throws(()=>cleanDialogueAction(invalid,project));
});
test('comment and review payloads never forward arbitrary edit fields',()=>{
 assert.deepEqual(cleanDialogueAction({operation:'comment',id,revision:1,comment:' test ',text:'injected'},project).entry,{id,revision:1,comment:'test'});
 assert.deepEqual(cleanDialogueAction({operation:'review',id,revision:1,status:'Approved',file:'injected'},project).entry,{id,revision:1,status:'Approved'});
 assert.throws(()=>cleanDialogueAction({operation:'comment',id,revision:1,comment:' '},project));
});
test('search, filters and 15 row pagination work together',()=>{
 const rows=Array.from({length:31},(_,i)=>({id:String(i),code:'EP01-SC001-D'+String(i+1).padStart(3,'0'),episode_id:'ep1',scene_id:'sc1',speaker_name:'Budi',speaker:'Budi',dialogue_text:'Kita mulai '+i,direction:'calm',media:[],shots:[]}));
 assert.equal(dialoguePage(rows,2).rows.length,15);assert.equal(dialoguePage(rows,3).rows.length,1);assert.equal(dialoguePage([],9).page,1);
 assert.equal(filterDialogues(rows,{query:'mulai',episode:'ep1',status:'Belum diunggah'}).length,31);assert.equal(filterDialogues(rows,{speaker:'Maya'}).length,0);
});
test('Brick tracks one square per dialogue and ignores inactive takes',()=>{
 const rows=[{id:'a',code:'EP01-SC001-D001',speaker:'Budi',dialogue_text:'Line',media:[{id:'old',file:{key:'x'},status:'Approved'}],active_media_id:null},{id:'b',code:'EP01-SC001-D002',speaker:'Maya',dialogue_text:'Reply',media:[{id:'active',file:{key:'y'},status:'Menunggu persetujuan'}],active_media_id:'active'}];
 assert.deepEqual(brickTotals(brickGroups({dialogues:dialogueBricks(rows),assets:[]}).dialogs),{total:2,uploaded:1});
});
test('upload verifies storage before database attachment; read-only approval does not request edit access',async()=>{
 const calls=[],service=dialoguesService({auth:{authorize:async(s,a,p,edit)=>calls.push(['permit',edit])},client:{request:async(path,{body})=>{calls.push(['rpc',body.operation]);return body.operation==='read'?{owner:'owner',canEdit:true}:{ok:true};}},storage:{verifyStudioUpload:async(...args)=>calls.push(['verify',...args])}},{token:'synthetic'});
 await service.write(project,{operation:'attach',id,revision:1,size:100,duration:4,file:{key:'asset-'+id,scope:project,type:'audio/mpeg',name:'dialog.mp3'}});
 assert.deepEqual(calls.map(x=>x[0]),['permit','rpc','verify','rpc']);assert.equal(calls[0][1],true);
 calls.length=0;await service.write(project,{operation:'review',id,revision:1,status:'Approved'});assert.equal(calls[0][1],false);assert.equal(calls[1][1],'review');
});
test('audio prompt preserves mid-line expression changes and falls back after an edit',()=>{
 const row={code:'EP01-SC002-D001',speaker:'Budi',speakerCode:'GT-CHAR-001',voice_type:'Dialog',dialogue_text:'Kunci ada. Dompet ada.',direction:'warm → dry',delivery_segments:[{cue:'warm',text:'Kunci ada.'},{cue:'dry',text:'Dompet ada.'}]};
 assert.match(dialogueAudioPrompt(row),/\[warm\] Kunci ada\.\n\[dry\] Dompet ada\./);assert.match(dialogueAudioPrompt({...row,dialogue_text:'Baris baru.'}),/\[warm → dry\] Baris baru\./);assert.doesNotMatch(dialogueAudioPrompt({...row,dialogue_text:'Baris baru.'}),/Kunci ada/);
});
test('shot dialogue links stay within the scene and do not duplicate existing links',()=>{
 const a={id:'a',revision:2,scene_id:'scene-a',dialogue_text:'Line',direction:'calm',speaker_asset_id:null,shots:[{shot_id:'shot-a'},{shot_id:'shot-b'}]},b={...a,id:'b',scene_id:'scene-b'},c={...a,id:'c',shots:[]};
 const result=dialoguesForShot([a,b,c],'scene-a','shot-a');assert.deepEqual(result.linked.map(r=>r.id),['a']);assert.deepEqual(result.available.map(r=>r.id),['c']);
 assert.deepEqual(linkDialogueToShot(a,'scene-a','shot-b').shots,['shot-a','shot-b']);assert.throws(()=>linkDialogueToShot(a,'scene-b','shot-c'));
});
test('scene read returns only matching dialogues and rejects an unrelated scene',async()=>{
 const snapshot={rows:[{id:'a',scene_id:'sc1'},{id:'b',scene_id:'sc2'}],scenes:[{id:'sc1',Episode:'ep1'},{id:'sc2',Episode:'ep2'}],episodes:[{id:'ep1'},{id:'ep2'}],shotOptions:[{id:'s1',sceneId:'sc1'},{id:'s2',sceneId:'sc2'}],speakers:[{id:'speaker'}]};
 const service=dialoguesService({auth:{authorize:async()=>{}},client:{request:async()=>snapshot},storage:{}},{token:'synthetic'});
 const result=await service.read(project,'sc1');assert.deepEqual(result.rows.map(r=>r.id),['a']);assert.deepEqual(result.shotOptions.map(r=>r.id),['s1']);assert.equal(result.episodes[0].id,'ep1');assert.equal(result.speakers.length,0);await assert.rejects(service.read(project,'unrelated'),/Scene tidak ditemukan/);
});
