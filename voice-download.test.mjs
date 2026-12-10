import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStudioMedia} from './lib/erp/project-studio-media.mjs';

for(const approved of [true,false])test('Voice Over signed download '+(approved?'available after approval':'blocked until approval'),async()=>{
  let downloads=0;
  const key='asset-00000000-0000-4000-8000-000000000001';
  const service=projectStudioMedia({
    auth:{authorize:async(session,module,project,edit)=>{assert.equal(module,'project');assert.equal(project,'synthetic-project');assert.equal(edit,false);}},
    client:{request:async(path,{body,token})=>{
      assert.equal(token,'synthetic-token');
      if(body.operation==='authorize-download')return {owner:'00000000-0000-4000-8000-000000000002'};
      if(body.operation==='read')return {rows:{Asset:[{Media:{key},'Asset lock':approved?'Approved':'Menunggu persetujuan'}]}};
      throw Error('Unexpected operation');
    }},
    storage:{previewUrl:()=> 'https://storage.invalid/preview',downloadUrl:(path,name)=>{downloads++;assert.equal(name,'Pip.wav');return 'https://storage.invalid/download';}}
  },{token:'synthetic-token'});
  const result=await service.get('synthetic-project',{key,type:'audio/wav',name:'Pip.wav'});
  assert.equal(result.canDownload,approved);
  assert.equal(result.downloadUrl,approved?'https://storage.invalid/download':null);
  assert.equal(downloads,approved?1:0);
  assert.equal(result.url,'https://storage.invalid/preview');
});
