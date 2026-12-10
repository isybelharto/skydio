import test from "node:test";
import assert from "node:assert/strict";
import {cleanShots,sceneShotsService} from "./lib/erp/scene-shots.mjs";
const sample=()=>({masterPrompt:"Master",audio:"Audio",shots:[{
 id:"shot-1",code:"SH001",timecode:"00:00–00:05",framing:"Wide",scenario:"Arrival",prompt:"Cold light",
 dialogue:"",assets:["asset-1"],assetCodes:["ENV-01"],clip:null
}]});
test("shot payload mempertahankan rincian dan menolak ID atau kode ganda",()=>{
 const value=sample();
 assert.deepEqual(cleanShots(value,"A"),value);
 assert.throws(()=>cleanShots({...value,shots:[...value.shots,...value.shots]},"A"),{status:400});
 assert.throws(()=>cleanShots({...value,shots:[{...value.shots[0],code:"SC001"}]},"A"),{status:400});
});
test("clip lintas proyek dan file nonvideo ditolak",()=>{
 const value=sample(),clip={key:"asset-00000000-1111-2222-3333-444444444444",scope:"B",type:"video/mp4",name:"clip.mp4"};
 value.shots[0].clip=clip;
 assert.throws(()=>cleanShots(value,"A"),{status:400});
 value.shots[0].clip={...clip,scope:"A",type:"image/png"};
 assert.throws(()=>cleanShots(value,"A"),{status:400});
});
test("read only tidak dapat menyimpan atau menerbitkan URL clip asing",async()=>{
 const calls=[],storage={previewUrl(){assert.fail("No URL");},downloadUrl(){assert.fail("No URL");}};
 const service=sceneShotsService({storage,auth:{async authorize(s,m,p,edit){if(edit)throw Object.assign(Error("Denied"),{status:403});}},
 client:{async request(path,options){calls.push(options.body);return {owner:"owner",payload:sample()};}}},{token:"synthetic"});
 await assert.rejects(service.save("A","scene-1",{revision:0,payload:sample()}),{status:403});
 assert.equal(calls.length,0);
 await assert.rejects(service.media("A","scene-1","foreign"),{status:404});
});
test("save meneruskan revisi untuk mencegah perubahan tertimpa",async()=>{
 const calls=[];
 const service=sceneShotsService({auth:{async authorize(){}},client:{async request(path,options){calls.push(options.body);return {revision:3,payload:options.body.payload};}}},{token:"synthetic"});
 const result=await service.save("A","scene-1",{revision:2,payload:sample()});
 assert.equal(result.revision,3);assert.equal(calls[0].expected_revision,2);assert.equal(calls[0].scene_key,"scene-1");
});
