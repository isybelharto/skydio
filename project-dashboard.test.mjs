import test from 'node:test';
import assert from 'node:assert/strict';
import {productionStats,readProductionStats} from './lib/erp/project-dashboard.mjs';

test('counts distinct ACT per episode, actual shots and references without multiplying assets',()=>{
  const rows={Asset:[{id:'a',Kode:'EP01-F01',Kategori:'Aset Visual Utama',Subkategori:'Character Sheet',Media:{key:'file'},'Asset lock':'Approved'}],
    Episode:[{id:'ep1',Episode:'1'},{id:'ep2',Episode:'2'}],
    Storyline:[{id:'p1',Episode:'ep1',Act:'ACT 1'},{id:'p2',Episode:'ep1',Act:'ACT 1'},{id:'p3',Episode:'ep2',Act:'ACT 1'}],
    Scene:[{id:'s1',Episode:'ep1',Plot:'p1'},{id:'s2',Episode:'ep2',Plot:'p3'}]};
  const documents=[{scene_id:'s1',payload:{shots:[{id:'1',code:'SH001',prompt:'Ready',clip:{key:'clip'}},{id:'2',code:'SH002',prompt:''}]}},
    {scene_id:'s2',payload:{shots:[{id:'1',code:'SH001',prompt:'Second scene'}]}},
    {scene_id:'deleted',payload:{shots:[{id:'other',prompt:'Must not count'}]}}];
  const result=productionStats(rows,documents);
  assert.equal(result.acts,2);assert.equal(result.plots,3);assert.equal(result.shots,3);
  assert.equal(result.prompts,2);assert.equal(result.clips,1);assert.equal(result.withMedia,1);
  assert.equal(result.figurants,1);assert.equal(result.approved,1);
  assert.deepEqual(result.perEpisode.map(row=>[row.acts,row.scenes,row.shots]),[[1,1,2],[1,1,1]]);
});
test('empty projects remain zero and duplicate record IDs are not counted twice',()=>{
  assert.equal(productionStats().shots,0);assert.equal(productionStats().assets,0);
  assert.equal(productionStats({Episode:[{id:'a'},{id:'a'}]}).episodes,1);
});
test('project authorization rejects before reading studio or shot data',async()=>{
  let reads=0;
  await assert.rejects(readProductionStats({auth:{authorize:async()=>{throw Object.assign(Error('Denied'),{status:403});}},client:{request:async()=>{reads++;}}},
    {token:'synthetic'},{read:async()=>{reads++;}},'project-a'),/Denied/);
  assert.equal(reads,0);
});
test('shot requests use the session token, project filter and complete pagination',async()=>{
  const urls=[];
  const documents=Array.from({length:501},(_,index)=>({scene_id:'s'+index,payload:{shots:[{id:'sh'+index,prompt:'Ready'}]}}));
  const result=await readProductionStats({auth:{authorize:async(session,module,project,edit)=>{assert.equal(project,'project-a');assert.equal(edit,false);}},client:{request:async(url,options)=>{
    assert.equal(options.token,'synthetic');urls.push(url);
    const params=new URL('http://local'+url).searchParams;
    assert.equal(params.get('project_id'),'eq.project-a');
    const offset=Number(params.get('offset'));return documents.slice(offset,offset+500);
  }}},{token:'synthetic'},{read:async()=>({revision:45,rows:{Scene:documents.map(row=>({id:row.scene_id}))}})},'project-a');
  assert.equal(urls.length,2);assert.equal(result.stats.shots,501);assert.equal(result.revision,45);
});
