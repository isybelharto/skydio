import test from 'node:test';
import assert from 'node:assert/strict';
import {marketingWorkspace} from './lib/erp/marketing-workspace.mjs';
import {skydioIpOptions} from './lib/erp/skydio-ip.mjs';
const id='11111111-1111-4111-8111-111111111111';
function workspace(){let saved;const api=marketingWorkspace({client:{request:async(path,options)=>{saved=options.body;return [saved];}},auth:{authorize:async()=>{}},storage:{}},{token:'synthetic',user:{id:'synthetic'}});return {api,get saved(){return saved}};}
const base={id,title:'Synthetic',description:'',file_size:10};
test('Skydio available along with every existing IP',()=>assert.deepEqual(skydioIpOptions,['Skydio','MOI','Layar Rasa','Setan Nyaris Sarjana','Imah Abi']));
test('video can be uploaded into each IP category',async()=>{for(const ip_name of skydioIpOptions){const x=workspace();await x.api.reserve(null,{...base,kind:'video',file_name:'clip.mp4',ip_name});assert.equal(x.saved.ip_name,ip_name);}});
test('old video upload client defaults to Skydio',async()=>{const x=workspace();await x.api.reserve(null,{...base,kind:'video',file_name:'clip.mp4'});assert.equal(x.saved.ip_name,'Skydio');});
test('IP document accepts new Skydio category',async()=>{const x=workspace();await x.api.reserve(null,{...base,kind:'ip',file_name:'asset.pdf',ip_name:'Skydio'});assert.equal(x.saved.ip_name,'Skydio');});
test('invalid IP rejected before any insert',async()=>{const x=workspace();await assert.rejects(x.api.reserve(null,{...base,kind:'video',file_name:'clip.mp4',ip_name:'Unknown'}),e=>e.status===400);assert.equal(x.saved,undefined);});
test('upload permissions still enforced',async()=>{let written=false;const api=marketingWorkspace({client:{request:()=>{written=true;}},auth:{authorize:async()=>{throw Object.assign(Error('denied'),{status:403})}},storage:{}},{token:'synthetic',user:{id:'synthetic'}});await assert.rejects(api.reserve(null,{...base,kind:'video',file_name:'clip.mp4',ip_name:'MOI'}),e=>e.status===403);assert.equal(written,false);});
