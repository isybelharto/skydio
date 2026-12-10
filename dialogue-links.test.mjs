import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRelationHref,linkedDialogueShots,requestedShotId} from './lib/erp/dialogue-links.mjs';
test('Shot links resolve only persisted UUIDs in the same Scene',()=>{
 const options=[{id:'shot-a',sceneId:'scene-a',code:'SH001'},{id:'shot-b',sceneId:'scene-b',code:'SH001'}];
 assert.deepEqual(linkedDialogueShots({scene_id:'scene-a',shots:[{shot_id:'shot-b'},{shot_id:'missing'},{shot_id:'shot-a'}]},options),[options[0]]);
});
test('project relations round-trip to the correct destination without losing UUIDs',()=>{
 for(const relation of [{episode:'episode-id'},{plot:'plot-id'},{scene:'scene-id',shot:'shot-id'},{asset:'asset-id'},{dialogue:'dialogue-id'}]){
  const url=new URL(projectRelationHref('project-id',relation),'https://erp.skydio.id');
  assert.equal(url.pathname,'/project');assert.equal(url.searchParams.get('project'),'project-id');
  assert.equal(url.searchParams.get('tab'),relation.asset||relation.dialogue?'asset':'storyline');
  for(const [key,value] of Object.entries(relation))assert.equal(url.searchParams.get(key),value);
  if(relation.dialogue)assert.equal(url.searchParams.get('asset-group'),'audio');
 }
});
test('opening a Shot hyperlink selects its tab, with safe stale-link fallback',()=>{
 const shots=[{id:'first'},{id:'second'}];
 assert.equal(requestedShotId(shots,'second','first'),'second');
 assert.equal(requestedShotId(shots,'deleted','second'),'second');
 assert.equal(requestedShotId(shots,'deleted','unknown'),'first');
 assert.equal(requestedShotId([],null,null),'');
});
