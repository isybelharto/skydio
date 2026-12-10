export function projectRelationHref(project,relation={}){
 const params=new URLSearchParams({project,tab:relation.asset||relation.dialogue?'asset':'storyline'});
 if(relation.asset){params.set('asset',relation.asset);}
 else if(relation.dialogue){params.set('asset-group','audio');params.set('dialogue',relation.dialogue);}
 else for(const key of ['episode','plot','scene','shot'])if(relation[key])params.set(key,relation[key]);
 return '/project?'+params.toString();
}
export function linkedDialogueShots(row,options=[]){
 return (row.shots||[]).map(link=>options.find(shot=>shot.id===link.shot_id&&shot.sceneId===row.scene_id)).filter(Boolean);
}
export function requestedShotId(shots,requested,current){
 return shots.find(shot=>shot.id===requested)?.id||shots.find(shot=>shot.id===current)?.id||shots[0]?.id||'';
}
