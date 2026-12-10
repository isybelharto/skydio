const list=value=>Array.isArray(value)?value:[];
const hasText=value=>typeof value==='string'&&!!value.trim();
const media=value=>!!value?.key;
const unique=rows=>[...new Map(list(rows).filter(row=>row?.id).map(row=>[row.id,row])).values()];

const episodeAssetFields=['Asset Character Sheet','Asset Wardrobe','Asset Environment','Asset Prop & Vehicle','Moodboard','Storyboard','OpenPose','Voice Over','Sound effect','Original Score'];
const referenceIds=value=>Array.isArray(value)?value:typeof value==='string'&&value?[value]:[];
export function productionStats(rows={},shotDocuments=[],dialogueRows=[]){
  const assets=unique(rows.Asset),episodes=unique(rows.Episode),plots=unique(rows.Storyline),scenes=unique(rows.Scene);
  const sceneIds=new Set(scenes.map(row=>row.id));
  const shotsByScene=new Map(list(shotDocuments).filter(row=>sceneIds.has(row.scene_id)).map(row=>[row.scene_id,unique(row.payload?.shots)]));
  const shots=[...shotsByScene.values()].flat();
  const assetIds=new Set(assets.map(row=>row.id)),episodeIds=new Set(episodes.map(row=>row.id));
  const dialogues=unique(dialogueRows).filter(row=>!row.archived_at&&episodeIds.has(row.episode_id)&&sceneIds.has(row.scene_id));
  const audioFor=row=>list(row.media).find(item=>item.id===row.active_media_id&&media(item.file));
  const linkedAssets=new Set();
  const actsFor=items=>new Set(items.filter(row=>hasText(row.Act)&&row.Episode).map(row=>JSON.stringify([row.Episode,row.Act.trim().toUpperCase()]))).size;
  const approved=assets.filter(row=>row['Asset lock']==='Approved').length;
  const withMedia=assets.filter(row=>media(row.Media)).length;
  const categories=[...new Set(assets.map(row=>row.Kategori||'Tanpa kategori'))].map(category=>{
    const items=assets.filter(row=>(row.Kategori||'Tanpa kategori')===category);
    return {category,total:items.length,approved:items.filter(row=>row['Asset lock']==='Approved').length,
      withMedia:items.filter(row=>media(row.Media)).length,
      types:[...new Set(items.map(row=>row.Subkategori||'Tanpa jenis'))].map(type=>{const typed=items.filter(row=>(row.Subkategori||'Tanpa jenis')===type);return {type,count:typed.length,withMedia:typed.filter(row=>media(row.Media)).length,approved:typed.filter(row=>row['Asset lock']==='Approved').length};})};
  });
  const perEpisode=episodes.map(episode=>{
    const epPlots=plots.filter(row=>row.Episode===episode.id);
    const plotIds=new Set(epPlots.map(row=>row.id));
    const epScenes=scenes.filter(row=>row.Episode===episode.id||(!row.Episode&&plotIds.has(row.Plot)));
    const epShots=epScenes.flatMap(row=>shotsByScene.get(row.id)||[]);
    const epAssets=new Set(episodeAssetFields.flatMap(field=>referenceIds(episode[field])).filter(id=>assetIds.has(id)));
    for(const id of epAssets)linkedAssets.add(id);
    const epDialogues=dialogues.filter(row=>row.episode_id===episode.id);
    return {id:episode.id,number:episode.Episode,title:episode.Judul,pic:episode.PIC,
      start:episode.Mulai,due:episode['Target finished'],acts:actsFor(epPlots),plots:epPlots.length,scenes:epScenes.length,
      shots:epShots.length,prompts:epShots.filter(row=>hasText(row.prompt)).length,clips:epShots.filter(row=>media(row.clip)).length,
      assets:epAssets.size,dialogues:epDialogues.length,audio:epDialogues.filter(audioFor).length,
      audioApproved:epDialogues.filter(row=>audioFor(row)?.status==='Approved').length,
      premise:hasText(episode['Premis / logline']),synopsis:hasText(episode.Sinopsis)};
  }).sort((a,b)=>String(a.number||'').localeCompare(String(b.number||''),'id',{numeric:true}));
  return {assets:assets.length,episodes:episodes.length,acts:actsFor(plots),plots:plots.length,scenes:scenes.length,shots:shots.length,
    prompts:shots.filter(row=>hasText(row.prompt)).length,clips:shots.filter(row=>media(row.clip)).length,
    generated:unique(rows['Video Generated']).length,finals:unique(rows['1 Minuted Final']).length,
    approved,pending:assets.length-approved,withMedia,withoutMedia:assets.length-withMedia,
    figurants:assets.filter(row=>/^EP\d{2}-F\d{2}$/.test(row.Kode||'')).length,
    scenesWithShots:scenes.filter(row=>(shotsByScene.get(row.id)||[]).length).length,
    linkedAssets:linkedAssets.size,assetLinks:perEpisode.reduce((total,row)=>total+row.assets,0),
    dialogues:dialogues.length,audio:dialogues.filter(audioFor).length,
    audioApproved:dialogues.filter(row=>audioFor(row)?.status==='Approved').length,
    audioRejected:dialogues.filter(row=>audioFor(row)?.status==='Ditolak').length,
    unmatchedSpeakers:dialogues.filter(row=>!row.speaker_asset_id).length,
    scenesWithDialogue:new Set(dialogues.map(row=>row.scene_id)).size,
    categories,perEpisode};
}

export async function readProductionStats({auth,client},session,studio,project){
  if(typeof project!=='string'||!/^\w[\w-]{0,179}$/.test(project))throw Object.assign(new Error('Proyek tidak valid.'),{status:400});
  await auth.authorize(session,'project',project,false);
  const snapshot=await studio.read(project);
  const shotDocuments=[];
  for(let offset=0;;offset+=500){
    const query=new URLSearchParams({project_id:'eq.'+project,select:'scene_id,payload',order:'scene_id.asc',limit:'500',offset:String(offset)});
    const batch=await client.request('/rest/v1/erp_scene_shots?'+query,{method:'GET',token:session.token});
    if(!Array.isArray(batch))throw Error('Data shot belum tersedia.');
    shotDocuments.push(...batch);
    if(batch.length<500)break;
  }
  const dialogueData=await client.request('/rest/v1/rpc/erp_project_dialogues',{method:'POST',token:session.token,body:{project_key:project,operation:'read',entry:{}}});
  if(!Array.isArray(dialogueData?.rows))throw Error('Data dialog belum tersedia.');
  return {stats:productionStats(snapshot.rows,shotDocuments,dialogueData.rows),revision:snapshot.revision,updatedAt:new Date().toISOString()};
}
