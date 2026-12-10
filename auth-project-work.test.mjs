import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { workService } from "./lib/erp/work.mjs";
import { burnUp } from "./lib/erp/project-production.mjs";

const manager=randomUUID(), member=randomUUID(), colleague=randomUUID();
const job="Video Editor & Post-Production Specialist";
function fixture(role="employee") {
  const rows={
    pm_team_accounts:[{manager_id:manager,member_id:member,starts_at:"2000-01-01",expires_at:"2100-01-01"}],
    erp_module_grants:[{module:"project",manager_id:manager,member_id:member,project_id:"A",can_edit:true,expires_on:"2099-01-01"}],
    erp_project_tasks:[member,colleague].map(member_id=>({id:randomUUID(),manager_id:manager,member_id,project_id:"A",project_name:"Project A",progress:10})),
    erp_work_items:[],
    erp_job_desks:[{id:randomUUID(),name:job}],
    erp_cash_advances:[],
    project_studio_documents:[
      {owner_id:manager,document:"team",payload:[{id:member,name:"Editor",job,contract:"3 bulan"}],revision:2},
      {owner_id:manager,document:"studio",payload:{clientProjects:[{id:"A",name:"Project A"}]}}
    ]
  };
  const writes=[];
  const client={async request(endpoint,options){
    assert.equal(options.token,"synthetic");
    const url=new URL(endpoint,"https://unit.invalid"), name=url.pathname.split("/").pop();
    if(name==="erp_hr_save_personnel"){writes.push({name,body:options.body});return true}
    if(name==="erp_project_production_metrics"){
      assert.deepEqual(options.body,{project_key:"A"});
      return {project:{Format:"series","Target unit":3,"Menit per unit":30},units:[{id:"u",format:"series",lockDate:"2026-11-28",runtime:30}]};
    }
    if(name==="pm-team"){
      if(options.body.action==="reset-password"){
        writes.push({name,body:options.body});
        return {username:"editor",password:"synthetic-password"};
      }
      return {accounts:[{member_id:member,username:"editor",expires_at:"2100-01-01T00:00:00+07:00"},{member_id:colleague}]};
    }
    const table=rows[name];assert.ok(table,name);
    const found=table.filter(row=>Array.from(url.searchParams).every(([k,v])=>k==="user_id"||!v.startsWith("eq.")||String(row[k])===v.slice(3)));
    if(name==="erp_cash_advances"&&options.method==="POST"){
      if(table.some(row=>row.id===options.body.id))throw Object.assign(Error("Duplicate"),{status:409});
      const row={...options.body,requested_by:manager,status:"pending",created_at:"2026-12-01T00:00:00Z"};
      table.push(row);
      return [structuredClone(row)];
    }
    if(name==="erp_job_desks"&&options.method&&options.method!=="GET"){
      if(options.method==="DELETE"){
        for(const row of found)table.splice(table.indexOf(row),1);
        return structuredClone(found);
      }
      if(table.some(row=>!found.includes(row)&&row.name.toLowerCase()===options.body.name.toLowerCase()) ||
        options.method==="POST"&&table.some(row=>row.name.toLowerCase()===options.body.name.toLowerCase())){
        throw Object.assign(Error("Duplicate"),{status:409});
      }
      if(options.method==="POST"){
        const row={id:randomUUID(),...options.body};
        table.push(row);
        return [structuredClone(row)];
      }
    }
    if(options.method==="POST"){writes.push({name,body:options.body});return null}
    if(options.method==="DELETE"){writes.push({name,path:endpoint});return options.representation?found:null}
    if(options.method==="PATCH"&&url.searchParams.has("expires_on")&&name==="erp_module_grants")return [];
    if(options.method==="PATCH"){writes.push({name,body:options.body});for(const r of found)Object.assign(r,options.body)}
    return structuredClone(found);
  }};
  const auth={async authorize(s,module,project,edit){
    if(role==="super_admin"||rows.erp_module_grants.some(g=>g.module===module&&g.project_id===(project||"")&&(!edit||g.can_edit)))return;
    throw Object.assign(Error("Denied"),{status:403});
  }};
  const service=workService({auth,client},{token:"synthetic",user:{id:role==="super_admin"?manager:randomUUID(),accountType:role}});
  return {rows,writes,...service};
}

test("Role Management saves only supported scopes and levels for provisioned staff", async () => {
  const admin = fixture("super_admin");
  const payload = {action:"grant",member,module:"hr",expires:"2099-01-01",edit:true};
  assert.deepEqual(await admin.read("access-options"), {
    members:[{id:member,name:"Editor"}],projects:[{id:"A",name:"Project A"}]
  });
  await admin.write(payload);
  assert.deepEqual(admin.writes[0].body, {
    manager_id:manager,member_id:member,module:"hr",project_id:"",expires_on:"2099-01-01",
    can_edit:true,project_role:"member",project_label:null
  });
  await admin.write({...payload,module:"finance",edit:false});
  for (const invalid of [
    { module:"website" }, { module:"finance" }, { project:"A" }, { role:"manager" },
    { module:"project" }, { expires:"2000-01-01" }
  ]) await assert.rejects(admin.write({...payload,...invalid}),{status:400});
  await assert.rejects(fixture().write(payload),{status:403});
  await assert.rejects(fixture().read("access-options"),{status:403});
  const id = randomUUID();
  admin.rows.erp_module_grants[0].id = id;
  await assert.rejects(fixture().write({action:"revoke-access",id}),{status:403});
  assert.deepEqual(await admin.write({action:"revoke-access",id}),{ok:true});
  await assert.rejects(admin.write({action:"revoke-access",id:randomUUID()}),{status:404});
});
test("assignment is independent from account provisioning and project grants",async()=>{
  const f=fixture("super_admin");
  const form={action:"assign",project:"A",member,job,due:"2027-01-20",responsibility:"Edit scene"};
  await f.write(form);
  assert.deepEqual(f.writes.map(w=>w.name),["erp_project_tasks"]);
  await assert.rejects(f.write({...form,member:colleague}),{status:400});
  await assert.rejects(f.write({...form,project:"B"}),{status:404});
  await f.write({action:"grant",project:"A",member,edit:true,expires:"2027-03-01"});
  assert.equal(f.writes[1].name,"erp_module_grants");
});
test("employee can see and update their own task but not peers or another project",async()=>{
  const f=fixture(), [own,peer]=f.rows.erp_project_tasks;
  assert.deepEqual((await f.read("project","A")).tasks.map(r=>r.id),[own.id]);
  assert.deepEqual((await f.read("project","")).projects,[{id:"A",name:"Project A"}]);
  await assert.rejects(f.read("project","B"),{status:403});
  const action={action:"progress",project:"A",id:own.id,previous:10,progress:40};
  await f.write(action);
  assert.equal(own.progress,40);
  await assert.rejects(f.write(action),{status:409});
  await assert.rejects(f.write({...action,id:peer.id}),{status:403});
  f.rows.erp_module_grants[0].can_edit=false;
  await assert.rejects(f.write({...action,previous:40}),{status:403});
  f.rows.erp_module_grants.length=0;
  assert.deepEqual((await f.read("project","")).tasks,[]);
});
test("HR writes personnel only; HR and Website identities cannot provision accounts or assign",async()=>{
  const f=fixture();
  f.rows.erp_module_grants.push({module:"hr",project_id:"",can_edit:true,manager_id:manager});
  await f.write({action:"personnel",name:"Editor",job,contract:"3",revision:2});
  assert.equal(f.writes[0].name,"erp_hr_save_personnel");
  for(const instance of [f,fixture("website_admin")]){
    for(const action of ["assign","account","grant"])await assert.rejects(instance.write({action,project:"A",member}),{status:403});
  }
});
test("Job desk catalog supports superuser CRUD and supplies the HR and project choices",async()=>{
  const admin=fixture("super_admin");
  assert.equal((await admin.read("job-desks"))[0].name,job);
  const {jobDesk:added}=await admin.write({action:"job-desk-create",name:"  Sound Designer  "});
  assert.equal(added.name,"Sound Designer");
  await assert.rejects(admin.write({action:"job-desk-create",name:"sound designer"}),{status:409});
  const {jobDesk:edited}=await admin.write({action:"job-desk-edit",id:added.id,previous:added.name,name:"Sound Lead"});
  assert.equal(edited.name,"Sound Lead");
  assert.deepEqual((await admin.read("hr")).jobDesks.find(row=>row.id===added.id),edited);
  assert.deepEqual((await admin.read("project","A")).jobDesks.find(row=>row.id===added.id),edited);
  await assert.rejects(admin.write({action:"job-desk-delete",id:added.id,previous:added.name}),{status:409});
  await admin.write({action:"job-desk-delete",id:added.id,previous:edited.name});
  assert.ok(!(await admin.read("job-desks")).some(row=>row.id===added.id));
  const original=admin.rows.erp_job_desks[0];
  await admin.write({action:"job-desk-delete",id:original.id,previous:original.name});
  const person={action:"personnel",name:"Editor",job,contract:"3",revision:2};
  await assert.rejects(admin.write(person),{status:400});
  await admin.write({...person,id:member});
  assert.equal(admin.rows.project_studio_documents[0].payload[0].job,job);
  await assert.rejects(admin.write({action:"assign",project:"A",member,job,due:"2027-01-20",responsibility:"Edit scene"}),{status:400});
});
test("HR personnel can read job options through HR but cannot manage the catalog",async()=>{
  const hr=fixture();
  hr.rows.erp_module_grants.push({module:"hr",project_id:"",can_edit:true,manager_id:manager});
  assert.equal((await hr.read("hr")).jobDesks[0].name,job);
  await assert.rejects(hr.read("job-desks"),{status:403});
  for(const action of ["job-desk-create","job-desk-edit","job-desk-delete"]){
    await assert.rejects(hr.write({action,name:"New role"}),{status:403});
  }
});
test("HR cash advance requires the roster, valid rupiah and appropriate HR access",async()=>{
  const form={action:"cash-advance-submit",id:randomUUID(),member,amount:1500000,purpose:"  Transport produksi  "};
  const hr=fixture();
  await assert.rejects(hr.read("cash-advances"),{status:403});
  const grant={module:"hr",project_id:"",can_edit:false,manager_id:manager};
  hr.rows.erp_module_grants.push(grant);
  assert.equal((await hr.read("cash-advances")).canSubmit,false);
  await assert.rejects(hr.write(form),{status:403});
  grant.can_edit=true;
  assert.deepEqual((await hr.read("cash-advances")).people,[{id:member,name:"Editor"}]);
  assert.equal((await hr.write(form)).request.amount_rupiah,1500000);
  assert.equal(hr.rows.erp_cash_advances[0].manager_id,manager);
  assert.equal(hr.rows.erp_cash_advances[0].purpose,"Transport produksi");
  await assert.rejects(hr.write({...form,member:colleague}),{status:400});
  await assert.rejects(hr.write({...form,amount:10.5}),{status:400});
  await assert.rejects(hr.write({action:"cash-advance-decide",id:form.id,status:"approved"}),{status:403});
});

test("Cash advance submission is retry-safe and only a pending request can be decided",async()=>{
  const admin=fixture("super_admin");
  const form={action:"cash-advance-submit",id:randomUUID(),member,amount:1500000,purpose:"Transport produksi"};
  const first=await admin.write(form);
  assert.equal(first.request.status,"pending");
  assert.deepEqual(await admin.write(form),first);
  await assert.rejects(admin.write({...form,amount:1700000}),{status:409});
  assert.equal(admin.rows.erp_cash_advances.length,1);
  const decision={action:"cash-advance-decide",id:form.id,status:"approved"};
  assert.equal((await admin.write(decision)).request.status,"approved");
  await assert.rejects(admin.write({...decision,status:"rejected"}),{status:409});
  assert.equal((await admin.read("cash-advances")).rows[0].status,"approved");
});
test("revoked employee contract removes task discovery and progress access",async()=>{
  const f=fixture();f.rows.pm_team_accounts[0].expires_at="2000-01-02";
  assert.deepEqual((await f.read("project","")).tasks,[]);
  await assert.rejects(f.write({action:"progress",project:"A",id:f.rows.erp_project_tasks[0].id,progress:70,previous:10}),{status:403});
});

test("project overview exposes only selected production metadata for Bell", async () => {
  const f=fixture("super_admin");
  const studio=f.rows.project_studio_documents.find(row=>row.document==="studio").payload;
  studio.clientProjects[0].documents=[{id:"brief",name:"Brief A",key:"internal-storage-key"}];
  f.rows.project_studio_documents.push({owner_id:manager,document:"production",payload:{
    clientProduction:{
      A:{units:[{id:"ep",title:"Episode A"}],registers:{Asset:[{id:"asset","Nama aset":"Character",Media:{key:"private-media"}}]}},
      B:{units:[{id:"other",title:"Private episode B"}]}
    }
  }});
  const {overview}=await f.read("project","A");
  assert.equal(overview.assets[0].name,"Character");
  assert.ok(Array.isArray(overview.summaries.Storyline));
  assert.ok(Array.isArray(overview.summaries["Anggaran"]));
  assert.deepEqual(overview.episodes.map(row=>row.title),["Episode A"]);
  assert.equal(overview.documents[0].name,"Brief A");
  assert.doesNotMatch(JSON.stringify(overview),/private-media|internal-storage-key/);
  assert.equal((await fixture().read("project","A")).overview,null);
});

test("Project dashboard calculates QC, attention and burn-up, with Finance scoped independently",async()=>{
  const admin=fixture("super_admin");
  const studio=admin.rows.project_studio_documents.find(row=>row.document==="studio");
  Object.assign(studio.payload.clientProjects[0],{Format:"Series · 16:9","Target unit":3,"Menit per unit":30});
  const scope={
    units:[
      {id:"u",format:"series",lockDate:"2026-11-28",runtime:30},
      {id:"v",format:"vertical",stage:"I2V Generation",status:"Terhambat",pic:member}
    ],
    issues:[{unit:"v",status:"Terbuka",problem:"Periksa frame"},{unit:"v",status:"Diperbaiki",problem:"Periksa audio"}],
    plans:[{id:"w",format:"series",week:"2026-11-24",minutes:20,units:1}]
  };
  admin.rows.project_studio_documents.push({owner_id:manager,document:"production",revision:4,payload:{clientProduction:{A:scope}}});
  admin.rows.erp_work_items.push(...[["Anggaran",100],["Biaya",40]].map(([kind,amount])=>({kind,amount,module:"finance",project_id:"A",status:"Terbit"})));
  const {dashboard}=await admin.read("project","A");
  assert.equal(dashboard.tracks[0].targetMinutes,90);
  assert.equal(dashboard.tracks[0].minutes,30);
  assert.equal(dashboard.openIssues,2);
  assert.equal(dashboard.attention.length,1);
  assert.equal(dashboard.attention[0].pic,"Editor");
  assert.equal(dashboard.pipeline[0].stage,"Image-to-Video (I2V) Generation");
  assert.equal(dashboard.budget.remaining,60);
  assert.deepEqual(burnUp(dashboard.plans,dashboard.completed,"series","minutes"),[{week:"2026-11-23",target:20,actual:30}]);
  assert.deepEqual(burnUp(dashboard.plans,dashboard.completed,"vertical","units"),[]);
  assert.equal((await fixture().read("project","A")).dashboard,null);
  const pm=fixture();
  pm.rows.erp_module_grants[0].project_role="manager";
  const delegated=await pm.read("project","A");
  assert.equal(delegated.dashboard.tracks[0].minutes,30);
  assert.equal(delegated.dashboard.budget,null);
  assert.equal(delegated.overview,null);
  const target={action:"production-weekly-target",project:"A",format:"series",week:"2026-11-29",minutes:35,units:1};
  await assert.rejects(pm.write(target),{status:403});
  await admin.write(target);
  const updated=(await admin.read("project","A")).dashboard;
  assert.deepEqual(updated.plans,[{format:"series",week:"2026-11-23",minutes:35,units:1}]);
  assert.equal(updated.tracks[0].minutes,30);
  admin.rows.project_studio_documents.find(row=>row.document==="production").payload.clientProduction.A.registers={
    Anggaran:[
      {Status:"Disetujui","Versi baseline":1,"Jumlah unit":3,Tarif:10},
      {Status:"Disetujui","Versi baseline":2,"Jumlah unit":5,Tarif:30},
      {Status:"Draft","Versi baseline":3,"Jumlah unit":5,Tarif:35}
    ],
    Komitmen:[{id:"c","Nilai komitmen":30}],
    "Biaya aktual":[{"Komitmen terkait":"c","Biaya dibukukan":20},{"Biaya dibukukan":10}]
  };
  assert.deepEqual((await admin.read("project","A")).dashboard.budget,{remaining:110,source:"Baseline disetujui"});
});

test("Bell sees only accounts linked to the selected project and account actions keep their project scope", async () => {
  const f=fixture("super_admin");
  f.rows.erp_project_tasks.pop();
  const list=await f.write({action:"account",command:"list",project:"A"});
  assert.deepEqual(list.accounts.map(account=>account.member_id),[member]);
  await assert.rejects(f.write({action:"account",command:"history",project:"B",memberId:member,offset:0}),{status:404});
  const staff=fixture();
  await assert.rejects(staff.write({action:"account",command:"list",project:"A"}),{status:403});
});

test("module checkboxes use the managed account directory and write scoped read access", async () => {
  const admin=fixture("super_admin");
  admin.rows.pm_team_accounts.length=0;
  const data=await admin.read("permissions");
  assert.deepEqual(data.members,[{id:member,name:"Editor",username:"editor",canGrant:true}]);
  assert.equal(data.grants[0].project_id,"A");
  const action={action:"toggle-module-access",member,module:"finance",enabled:true};
  await assert.rejects(fixture().read("permissions"),{status:403});
  await assert.rejects(fixture().write(action),{status:403});
  await assert.rejects(admin.write({...action,module:"website"}),{status:400});
  await assert.rejects(admin.write({...action,module:"project"}),{status:400});
  await assert.rejects(admin.write({...action,module:"project",project:"B"}),{status:404});
  await assert.rejects(admin.write({...action,member:randomUUID()}),{status:404});
  assert.deepEqual(await admin.write(action),{enabled:true});
  assert.deepEqual(admin.writes[0].body,{
    manager_id:manager,member_id:member,module:"finance",project_id:"",expires_on:"2099-12-31",
    project_role:"member",project_label:null,can_edit:false
  });
  await admin.write({...action,module:"project",project:"A"});
  assert.equal(admin.writes[1].body.project_id,"A");
  assert.equal(admin.writes[1].body.project_label,"Project A");
  assert.deepEqual(await admin.write({...action,enabled:false}),{enabled:false});
  assert.equal(admin.writes[2].path,"/rest/v1/erp_module_grants?manager_id=eq."+manager+"&member_id=eq."+member+"&module=eq.finance&project_id=eq.");
});

test("password reset is restricted to the superuser and forwards only the target member", async () => {
  const admin=fixture("super_admin");
  const action={action:"account",command:"reset-password",memberId:member,username:"ignored",password:"ignored"};
  for (const role of ["employee","website_admin"]) await assert.rejects(fixture(role).write(action),{status:403});
  await assert.rejects(admin.write({...action,memberId:colleague}),{status:404});
  await assert.rejects(admin.write({...action,project:"B"}),{status:404});
  assert.deepEqual(await admin.write(action),{username:"editor",password:"synthetic-password"});
  assert.deepEqual(admin.writes,[{name:"pm-team",body:{action:"reset-password",memberId:member}}]);
});

test("Bell saves a client and a project draft without duplicating a retry", async () => {
  const f=fixture("super_admin"), id=randomUUID(), clientId=randomUUID();
  const doc=f.rows.project_studio_documents.find(row=>row.document==="studio");
  doc.revision=1;
  await f.write({action:"client-create",id:clientId,fields:{Nama:"Client A"}});
  const draft={action:"project-create",id,fields:{Nama:"Test project",Klien:clientId,
    "Model bisnis":"Jasa Produksi",PIC:member,Brief:"Brief test",
    "Kategori film":"AI Film Production","Jenis film":"Short Films",Format:"Series · 16:9","Target unit":1,"Menit per unit":30,
    "Nilai kontrak":150000000,Mulai:"2026-12-01",Tenggat:"2027-02-14"}};
  await assert.rejects(f.write({...draft,fields:{...draft.fields,Klien:randomUUID()}}),{status:400});
  await assert.rejects(fixture().write(draft),{status:403});
  await f.write(draft);
  await f.write(draft);
  const saved=doc.payload.clientProjects.filter(row=>row.id===id);
  assert.equal(saved.length,1);
  assert.equal(saved[0].Status,"Draft");
  assert.equal(saved[0].confirmed,false);
  assert.equal(saved[0].clientId,clientId);
  assert.deepEqual((await f.read("project",null)).projects.find(row=>row.id===id),{
    id,name:"Test project",clientId,client:"Client A",model:"Jasa Produksi",pic:member,brief:"Brief test",
    category:"AI Film Production",service:"Short Films",format:"Series · 16:9",units:1,minutes:30,
    value:150000000,start:"2026-12-01",end:"2027-02-14",status:"Draft",canApprove:true
  });
});

test("only Bell edits, approves and archives projects while preserving linked records", async () => {
  const admin=fixture("super_admin");
  const doc=admin.rows.project_studio_documents.find(row=>row.document==="studio");
  doc.revision=7;
  const documents=[{id:"brief",name:"Brief"}];
  Object.assign(doc.payload.clientProjects[0],{client:"Legacy client",Status:"Draft",documents,customMetadata:"keep"});
  doc.payload.clientProjects.push({id:"B",name:"Project B",Status:"Terhambat"});
  const edit={action:"project-update",id:"A",revision:7,fields:{Nama:"New title"}};
  const approve={action:"project-approve",id:"A",revision:8};
  const remove={action:"project-delete",id:"A",revision:9};
  for(const role of ["employee","website_admin"]) {
    const user=fixture(role);
    for(const action of [edit,approve,remove])await assert.rejects(user.write(action),{status:403});
  }
  await assert.rejects(admin.write({...edit,revision:6}),{status:409});
  await admin.write(edit);
  assert.equal(doc.payload.clientProjects[0].Status,"Draft");
  assert.equal(doc.payload.clientProjects[0].customMetadata,"keep");
  await assert.rejects(admin.write({...approve,id:"B"}),{status:409});
  await admin.write(approve);
  await admin.write(approve);
  assert.equal(doc.revision,9);
  assert.equal(doc.payload.clientProjects[0].confirmed,true);
  const active=(await admin.read("project","")).projects.find(row=>row.id==="A");
  assert.equal(active.name,"New title");
  assert.equal(active.status,"Aktif");
  assert.equal(active.canApprove,false);
  await assert.rejects(admin.write({...remove,revision:8}),{status:409});
  await admin.write(remove);
  await admin.write(remove);
  assert.equal(doc.revision,10);
  assert.deepEqual(doc.payload.clientProjects[0].documents,documents);
  assert.equal(admin.rows.erp_project_tasks.length,2);
  const directory=await admin.read("project","");
  assert.deepEqual(directory.projects.map(row=>row.id),["B"]);
  assert.deepEqual(directory.tasks,[]);
  await assert.rejects(admin.read("project","A"),{status:404});
  await assert.rejects(admin.write({...edit,revision:10}),{status:404});
});

test("delegated Project Manager sees team tasks and can edit only in the project with edit access", async () => {
  const f=fixture(), [own,peer]=f.rows.erp_project_tasks;
  f.rows.erp_module_grants[0].project_role="manager";
  const otherProject={...peer,id:randomUUID(),project_id:"B",project_name:"Project B"};
  f.rows.erp_project_tasks.push(otherProject);
  const report=await f.read("project","A");
  assert.equal(report.projectManager,true);
  assert.deepEqual(report.tasks.map(item=>item.id),[own.id,peer.id]);
  const edit={action:"progress",project:"A",id:peer.id,progress:50,previous:10};
  await f.write(edit);
  assert.equal(peer.progress,50);
  await assert.rejects(f.write({...edit,project:"B",id:otherProject.id}),{status:403});
  await assert.rejects(f.write({action:"account",command:"list",project:"A"}),{status:403});
  await assert.rejects(f.write({action:"grant",project:"A",member:colleague}),{status:403});
  f.rows.erp_module_grants[0].can_edit=false;
  assert.equal((await f.read("project","A")).tasks.some(task=>task.canEdit), false);
  await assert.rejects(f.write({...edit,previous:50}),{status:403});
});

test("a manager can discover the delegated project before its first assignment", async () => {
  const f=fixture();
  f.rows.erp_module_grants[0].project_role="manager";
  f.rows.erp_module_grants[0].project_label="Project A";
  f.rows.erp_project_tasks.length=0;
  assert.deepEqual((await f.read("project","")).projects,[{id:"A",name:"Project A"}]);
});
