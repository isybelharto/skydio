export const brickUploaded=record=>record?.uploaded===true;
export function brickGroups(data={}){
 const shots=Array.isArray(data.shots)?data.shots:[],assets=Array.isArray(data.assets)?data.assets:[],episodes=Array.isArray(data.episodes)?data.episodes:[];
 const natural=(a,b)=>String(a.code||a.name||'').localeCompare(String(b.code||b.name||''),'id',{numeric:true});
 const shotGroups=episodes.map(episode=>({id:episode.id,label:'EP'+String(episode.number).padStart(2,'0')+' · '+(episode.title||'Episode'),items:shots.filter(s=>s.episodeId===episode.id).sort((a,b)=>String(a.sceneCode).localeCompare(String(b.sceneCode),'id',{numeric:true})||natural(a,b)).map(s=>({...s,kind:'Shot',name:s.sceneTitle,displayCode:[s.sceneCode,s.code].filter(Boolean).join(' / ')}))}));
 const orphan=shots.filter(s=>!episodes.some(ep=>ep.id===s.episodeId));if(orphan.length)shotGroups.push({id:'unassigned',label:'Episode belum terhubung',items:orphan.map(s=>({...s,kind:'Shot',displayCode:[s.sceneCode,s.code].filter(Boolean).join(' / ')}))});
 const assetGroups=[];for(const asset of assets){const key=[asset.category||'Lainnya',asset.type||'Tanpa jenis'].join(' · ');let group=assetGroups.find(g=>g.id===key);if(!group){group={id:key,label:key,items:[]};assetGroups.push(group);}group.items.push({...asset,kind:'Aset',displayCode:asset.code||asset.name});}assetGroups.forEach(g=>g.items.sort(natural));
 const voices=Array.isArray(data.dialogues)?data.dialogues:assets.filter(asset=>asset.category==='Aset Audio'&&asset.type==='Voice Over & Dialogue');
 const dialogGroups=[];for(const voice of voices){const ep=String(voice.code||'').match(/(?:^|-)EP(\d{2})(?:-|$)/)?.[1];const key=ep?'EP'+ep:'Umum';let group=dialogGroups.find(g=>g.id===key);if(!group){group={id:key,label:ep?'EP'+ep+' · Dialog':'Voice Over umum / peran suara',items:[]};dialogGroups.push(group);}group.items.push({...voice,kind:'Dialog',displayCode:voice.code||voice.name});}dialogGroups.sort((a,b)=>a.id.localeCompare(b.id,'id',{numeric:true}));dialogGroups.forEach(g=>g.items.sort(natural));
 return {shots:shotGroups.filter(g=>g.items.length),assets:assetGroups,dialogs:dialogGroups};
}
export function brickTotals(groups=[]){const items=groups.flatMap(group=>group.items);return {total:items.length,uploaded:items.filter(brickUploaded).length};}
export function brickFiltered(groups,query='',state='all'){
 const term=query.trim().toLocaleLowerCase('id');return groups.map(group=>({...group,items:group.items.filter(item=>(state==='all'||brickUploaded(item)===(state==='uploaded'))&&`${item.displayCode||''} ${item.name||''} ${group.label}`.toLocaleLowerCase('id').includes(term))})).filter(group=>group.items.length);
}
export function nextBrick(index,key,length,columns=1){const stride=Math.max(1,Math.floor(columns)||1);const delta={ArrowUp:-stride,ArrowDown:stride,ArrowLeft:-1,ArrowRight:1}[key];return key==='Home'?0:key==='End'?length-1:delta===undefined?index:Math.max(0,Math.min(length-1,index+delta));}
