import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { projectFiles } from "./lib/erp/project-files.mjs";

function fixture() {
  const owner=randomUUID(), manager=randomUUID(), visitor=randomUUID(), rows=new Map();
  const calls=[], discarded=[];
  const storage={
    prepareUpload(key) {calls.push(["ticket",key]); return {url:key};},
    async publishUpload(key,size,type,source=key) {
      calls.push(["publish",source]); return key+"/"+randomUUID();
    },
    async discard(key) {discarded.push(key);},
    async discardUpload() {},
    downloadUrl(key) {return key;}
  };
  function as(user) {
    const session={user:{id:user},token:"synthetic"};
    const auth={async authorize(_session,_module,project,edit) {
      if(project!=="A" || (edit && user===visitor))throw Object.assign(Error("Forbidden"),{status:403});
    }};
    const studio={async read(project) {await auth.authorize(session,"project",project,false); return {canEdit:user!==visitor};}};
    const client={async request(endpoint,{method="GET",body,token}) {
      assert.equal(token,"synthetic");
      const {pathname,searchParams}=new URL(endpoint,"https://example.invalid");
      if(pathname.endsWith("/rpc/erp_project_studio"))return {owner};
      if(pathname.endsWith("/rpc/erp_project_manager_allowed"))
        return body.owner===owner && body.project_key==="A" && body.for_edit && user===manager;
      const matches=r=>Array.from(searchParams).every(([key,value])=>
        !value.startsWith("eq.") || String(r[key])===value.slice(3));
      const found=[...rows.values()].filter(matches);
      if(pathname.endsWith("/erp_project_file_listing"))
        return found.filter(r=>r.ready && (!r.deleting || user===manager)).map(r=>({
          ...r,can_edit:!r.deleting && r.uploader_id===user,can_delete:user===manager}));
      assert.equal(pathname,"/rest/v1/erp_project_files");
      if(method==="GET")return structuredClone(found);
      if(method==="POST") {
        if(rows.has(body.id))throw Object.assign(Error("Conflict"),{status:409});
        const row={...body,uploader_id:user,uploader_name:user===owner?"Pengunggah contoh":"PM contoh",
          revision:randomUUID(),ready:false,deleting:false,created_at:new Date(2026,11,1).toISOString()};
        rows.set(row.id,row); return [structuredClone(row)];
      }
      if(method==="PATCH") {
        for(const row of found){
          if(body.ready)row.uploaded_at=new Date(2026,11,2).toISOString();
          Object.assign(row,body);
        }
        return structuredClone(found);
      }
      if(method==="DELETE") { for(const row of found)rows.delete(row.id); return null; }
      assert.fail("Unexpected database request");
    }};
    return projectFiles({auth,client,storage},session,studio);
  }
  const author=as(owner), pm=as(manager);
  async function create(uploader=author) {
    const id=randomUUID(),body={id,title:"Brief produksi",name:"brief.pdf",size:42};
    await uploader.start("A",body);
    await uploader.finish("A",id);
    return {...rows.get(id)};
  }
  return {rows,storage,calls,discarded,author,pm,reader:as(visitor),create};
}

test("judul wajib sebelum tiket terbit, atribusi dan tanggal berasal dari server", async()=>{
  const f=fixture(),id=randomUUID();
  await assert.rejects(f.author.start("A",{id,title:"  ",name:"brief.pdf",size:10}),{status:400});
  assert.equal(f.calls.length,0);assert.equal(f.rows.size,0);
  const input={id,title:"  Brief produksi  ",name:"brief.pdf",size:30,uploader_id:randomUUID(),uploader_name:"Salah",uploaded_at:"1900-01-01"};
  const ticket=await f.author.start("A",input);
  assert.equal((await f.author.start("A",input)).url,ticket.url);
  assert.equal((await f.author.list("A")).rows.length,0);
  await f.author.finish("A",id);
  assert.equal((await f.author.start("A",input)).completed,true);
  const [row]=(await f.author.list("A")).rows;
  assert.equal(row.title,"Brief produksi"); assert.equal(row.uploader_name,"Pengunggah contoh");
  assert.ok(Date.parse(row.uploaded_at)>Date.parse(row.created_at));
  assert.equal(row.can_edit,true);assert.equal(row.can_delete,false);
});

test("hanya pengunggah dapat mengedit dan hanya PM proyek dapat menghapus",async()=>{
  const f=fixture(),row=await f.create(),change={title:"Naskah final",revision:row.revision,changeId:randomUUID()};
  assert.equal((await f.pm.list("A")).rows[0].can_edit,false);
  assert.equal((await f.pm.list("A")).rows[0].can_delete,true);
  await assert.rejects(f.pm.edit("A",row.id,change,"edit"),{status:403});
  await assert.rejects(f.reader.edit("A",row.id,change,"edit"),{status:403});
  await assert.rejects(f.author.remove("A",row.id,row.revision),{status:403});
  await assert.rejects(f.pm.remove("B",row.id,row.revision),{status:403});
  await f.author.edit("A",row.id,change,"edit");
  assert.equal(f.rows.get(row.id).title,"Naskah final");
  assert.equal(f.rows.get(row.id).uploaded_at,row.uploaded_at);
  assert.equal((await f.author.edit("A",row.id,change,"edit")).completed,true);
  await assert.rejects(f.author.edit("A",row.id,{...change,changeId:randomUUID()},"edit"),{status:409});
  await assert.rejects(f.pm.remove("A",row.id,row.revision),{status:409});
  const own=await f.create(f.pm);
  const pmRow=(await f.pm.list("A")).rows.find(doc=>doc.id===own.id);
  assert.ok(pmRow.can_edit && pmRow.can_delete);
});

test("penggantian menjaga versi lama sampai selesai dan percobaan ulang memakai berkas yang sama",async()=>{
  const f=fixture(),row=await f.create();
  const input={title:"Brief baru",changeId:randomUUID(),revision:row.revision,name:"baru.pdf",size:12};
  const ticket=await f.author.edit("A",row.id,input,"replace-start");
  assert.ok(ticket.url.includes(row.id+"-"+input.changeId));
  const publish=f.storage.publishUpload;
  f.storage.publishUpload=async()=>{throw Object.assign(Error("Storage unavailable"),{status:503});};
  await assert.rejects(f.author.edit("A",row.id,input,"replace-finish"),{status:503});
  assert.equal(await f.author.download("A",row.id),row.published_key);
  f.storage.publishUpload=publish;
  await f.author.edit("A",row.id,input,"replace-finish");
  const fresh=f.rows.get(row.id);
  assert.notEqual(fresh.published_key,row.published_key);
  assert.equal(fresh.file_name,"baru.pdf");assert.equal(fresh.uploaded_at,row.uploaded_at);
  assert.equal(fresh.uploader_id,row.uploader_id);
  assert.ok(f.discarded.includes(row.published_key));
  assert.equal((await f.author.edit("A",row.id,input,"replace-start")).completed,true);
});

test("saat Cloudeka gagal, PM dapat mengulangi hapus dan unduhan tertutup",async()=>{
  const f=fixture(),row=await f.create(),discard=f.storage.discard;
  f.storage.discard=async()=>{throw Error("offline");};
  await assert.rejects(f.pm.remove("A",row.id,row.revision),{status:503});
  assert.equal((await f.author.list("A")).rows.length,0);
  assert.equal((await f.pm.list("A")).rows[0].deleting,true);
  await assert.rejects(f.author.download("A",row.id),{status:404});
  f.storage.discard=discard;
  await f.pm.remove("A",row.id,row.revision);
  assert.equal(f.rows.size,0);assert.deepEqual(f.discarded,[row.published_key]);
  assert.deepEqual(await f.pm.remove("A",row.id,row.revision),{ok:true});
});
