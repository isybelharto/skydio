import assert from "node:assert/strict";
import test from "node:test";
import { projectStudioService } from "./lib/erp/studio-workspace.mjs";
import { createOriginPolicy } from "./lib/erp/auth/origin.mjs";
import { createSupabaseAuthClient } from "./lib/erp/auth/supabase.mjs";

function fixture(edit=true) {
  const calls=[];
  const session={token:"synthetic"};
  const auth={async authorize(s,module,project,needsEdit) {
    assert.equal(s,session);
    assert.equal(module,"project");
    if(project!=="A"||(needsEdit&&!edit))throw Object.assign(Error("Denied"),{status:403});
  }};
  const client={async request(path,options) {
    calls.push({path,options});
    if(options.body?.operation==="read")return {project:{name:"A",format:"series"},revision:4,canEdit:edit,
      rows:{Episode:[{title:"E1",id:"ep"}],Storyline:[]}};
    return {id:"shot"};
  }};
  return {calls,...projectStudioService({auth,client},session)};
}

test("Studio delegates only the selected project's records and respects read-only scope",async()=>{
  const readOnly=fixture(false);
  const studio=await readOnly.read("A");
  assert.equal(studio.canEdit,false);
  assert.equal(studio.project.format,"Series · 16:9");
  assert.equal(studio.rows.Episode[0].Episode,"E1");
  await assert.rejects(readOnly.read("B"),{status:403});
  await assert.rejects(readOnly.write("A",{kind:"Storyline",operation:"save"}),{status:403});
  await assert.rejects(readOnly.media("A","put"),{status:403});
  await assert.rejects(readOnly.media("B","get","asset-00000000-1111-2222-3333-444444444444"),{status:403});
  assert.equal(readOnly.calls.length,1);
});

test("Storyline keeps legacy inputs, validates revision and forwards no arbitrary properties",async()=>{
  const studio=fixture();
  const record={id:"shot","Kode plot":"P01",Scene:"scene-1",Plot:"An entrance",Prompt:"Dolly shot","Tag aset":"cast",Retry:2,
    "Status video":"In Progress","Catatan hasil":"Review cut",Transkrip:"Dialogue",Video:null,private:"drop"};
  await studio.write("A",{kind:"Storyline",operation:"save",revision:4,record});
  const {body}=studio.calls[0].options;
  const {private:ignored,...allowed}=record;
  assert.deepEqual(body,{project_key:"A",record_kind:"Storyline",operation:"save",expected_revision:4,entry:allowed});
  await assert.rejects(studio.write("A",{kind:"Storyline",operation:"save",revision:-1,record}),{status:400});
  await assert.rejects(studio.write("A",{kind:"Storyline",operation:"save",revision:4,record:{...record,Retry:100000}}),{status:400});
  await assert.rejects(studio.write("A",{kind:"Asset",operation:"save",revision:4,record:{id:"a","Nama aset":"Title"}}),{status:400});
});

test("file upload alone accepts binary MIME with same-origin enforcement and streams the body",async()=>{
  const policy=createOriginPolicy();
  const make=origin=>new Request("https://erp.skydio.id/api/erp-project-studio?upload=1",{
    method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"video/mp4"},body:"test"
  });
  const request=make("https://erp.skydio.id");
  assert.equal(policy.assertMutationRequest(request,{upload:true}),true);
  assert.throws(()=>policy.assertMutationRequest(request),{status:415});
  assert.throws(()=>policy.assertMutationRequest(make("https://else.invalid"),{upload:true}),{status:403});
  const client=createSupabaseAuthClient({projectUrl:"https://test.invalid",publishableKey:"sb_publishable_synthetic",
    fetchImpl:async(url,options)=>{
      assert.equal(new URL(url).searchParams.get("studio-project"),"A");
      assert.equal(options.headers["Content-Type"],"video/mp4");
      assert.equal(options.headers.Authorization,"Bearer synthetic");
      assert.equal(options.duplex,"half");
      assert.equal(await new Response(options.body).text(),"test");
      return Response.json({key:"synthetic"});
    }
  });
  const studio=projectStudioService({client,auth:{async authorize(session,module,project,edit) {
    assert.deepEqual([module,project,edit],["project","A",true]);
  }}},{token:"synthetic"});
  assert.deepEqual(await studio.media("A","put",null,{stream:request.body,contentType:"video/mp4"}),{key:"synthetic"});
});
