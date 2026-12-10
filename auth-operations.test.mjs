import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { workService } from "./lib/erp/work.mjs";

test("Operations cards use stored project scope and revision when moved",async()=>{
  const id=randomUUID();
  const items=[{id,module:"operations",kind:"Risiko",title:"Review produksi",status:"Terbuka",project_id:"A",revision:1}];
  const calls=[];
  const client={async request(endpoint,options) {
    assert.equal(options.token,"synthetic");
    calls.push({endpoint,options});
    const params=new URL(endpoint,"https://local.invalid").searchParams;
    if(endpoint.includes("erp_module_grants"))return [{project_id:"A",can_edit:true}];
    if(options.method==="POST") {
      const item={...options.body,revision:1};items.push(item);return [item];
    }
    const found=items.filter(item=>Array.from(params).every(([key,value])=>
      !value.startsWith("eq.")||String(item[key])===value.slice(3)));
    if(options.method==="PATCH") {
      for(const item of found)Object.assign(item,options.body,{revision:item.revision+1});
    }
    return structuredClone(found);
  }};
  let mayEdit=true;
  const auth={async authorize(session,module,project,edit) {
    if(module!=="operations"||project!=="A"||(edit&&!mayEdit))throw Object.assign(Error("Denied"),{status:403});
  }};
  const service=workService({client,auth},{token:"synthetic",user:{id:randomUUID(),accountType:"employee"}});
  assert.equal((await service.read("operations","A")).items[0].canEdit,true);
  const move={action:"operation-move",id,revision:1,status:"Berjalan",project:"B"};
  const moved=await service.write(move);
  assert.equal(moved.status,"Berjalan");
  assert.equal(moved.project_id,"A");
  assert.deepEqual(calls.at(-1).options.body,{status:"Berjalan"});
  await assert.rejects(service.write(move),{status:409});
  const create={action:"operation-create",id:randomUUID(),kind:"Keputusan",title:"Konfirmasi jadwal",
    project:"A",status:"Terbuka",party:"PIC",due_date:"2026-12-09",notes:"Cek ketersediaan"};
  await assert.rejects(service.write({...create,project:"B"}),{status:403});
  assert.equal((await service.write(create)).title,"Konfirmasi jadwal");
  mayEdit=false;
  await assert.rejects(service.write({...move,revision:2}),{status:403});
});

test("Task cards require workspace access and never use a project scope",async()=>{
  const id=randomUUID(), riskId=randomUUID();
  const rows=[{id:riskId,module:"operations",kind:"Risiko",project_id:"P",revision:1,status:"Terbuka"}];
  const client={async request(endpoint,{method,body}) {
    if(endpoint.includes("erp_module_grants"))return [{project_id:"",can_edit:true}];
    const params=new URL(endpoint,"https://local.invalid").searchParams;
    const found=rows.filter(row=>[...params].every(([key,value])=>
      !value.startsWith("eq.")||String(row[key])===value.slice(3)));
    if(method==="POST"){
      const row={...body,revision:1};
      rows.push(row);
      return [row];
    }
    if(method==="PATCH")for(const row of found)Object.assign(row,body,{revision:row.revision+1});
    return found;
  }};
  const auth={async authorize(_,module,project,edit) {
    assert.equal(module,"operations");
    if((project===null&&!workspaceAccess)||edit&&!mayEdit)throw Object.assign(Error("Denied"),{status:403});
  }};
  let mayEdit=true,workspaceAccess=true;
  const api=workService({client,auth},{token:"synthetic",user:{id:randomUUID(),accountType:"employee"}});
  const create={action:"operation-task-create",id,kind:"Story",status:"Backlog",project:"P",
    title:"Review",party:"Editor",notes:"",due_date:null,task_priority:"High",task_points:3};
  await assert.rejects(api.write({...create,task_points:-1}),{status:400});
  await assert.rejects(api.write({...create,status:"Terbuka"}),{status:400});
  assert.equal((await api.write(create)).task_points,3);
  assert.equal(rows.find(row=>row.id===id).project_id,"");
  assert.deepEqual((await api.read("operation-tasks","P")).items.map(row=>row.id),[id]);
  assert.deepEqual((await api.read("operations","P")).items.map(row=>row.id),[riskId]);
  const move={action:"operation-task-move",id,revision:1,status:"In review",project:"Other"};
  await assert.rejects(api.write({...move,id:riskId}),{status:404});
  await assert.rejects(api.write({...move,action:"operation-move",status:"Berjalan"}),{status:404});
  assert.equal((await api.write(move)).status,"In review");
  await assert.rejects(api.write(move),{status:409});
  mayEdit=false;
  await assert.rejects(api.write({...move,revision:2}),{status:403});
  workspaceAccess=false;
  await assert.rejects(api.read("operation-tasks","P"),{status:403});
});
