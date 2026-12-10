import test from "node:test";
import assert from "node:assert/strict";
import { projectStudioService } from "./lib/erp/studio-workspace.mjs";
import { assetTypes } from "./lib/pm-production.js";

test("kode, profil, prompt dan UUID dipertahankan untuk setiap jenis aset",async()=>{
  for(const [category,types] of Object.entries(assetTypes))for(const subcategory of types){
    const calls=[];
    const service=projectStudioService({
      auth:{async authorize(){}},
      client:{async request(path,options){calls.push(options.body);return {id:"asset-1"};}}
    },{token:"synthetic"});
    const record={id:"asset-1",Kode:"TEST-001","Nama aset":"Aset uji",Kategori:category,Subkategori:subcategory,
      "Profile Character":"Profil uji","Prompt Character":"Prompt uji","Nama Character":"character-1",
      Media:{key:"asset-00000000-1111-2222-3333-444444444444",name:"media.png",scope:"A",type:"image/png"},
      Sampul:{key:"asset-11111111-1111-2222-3333-444444444444",name:"profile.png",scope:"A",type:"image/png"},
      private:"drop"};
    await service.write("A",{kind:"Asset",operation:"save",record,revision:1});
    const saved=calls[0].entry;
    assert.equal(saved.id,record.id,subcategory);
    assert.equal(saved.Kode,record.Kode,subcategory);
    assert.equal(saved["Profile Character"],record["Profile Character"],subcategory);
    assert.equal(saved["Prompt Character"],record["Prompt Character"],subcategory);
    assert.deepEqual(saved.Media,record.Media,subcategory);
    assert.deepEqual(saved.Sampul,record.Sampul,subcategory);
    assert.equal(saved.private,undefined);
  }
});

test("perubahan aset tetap memerlukan izin server",async()=>{
  const service=projectStudioService({auth:{async authorize(){throw Object.assign(Error("Denied"),{status:403});}},
    client:{async request(){assert.fail("Database must not be called");}}},{token:"synthetic"});
  await assert.rejects(service.write("A",{kind:"Asset",operation:"save",record:{id:"a"},revision:1}),{status:403});
});
