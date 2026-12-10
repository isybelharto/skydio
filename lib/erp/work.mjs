import { projectSections, moduleSections } from "./project-sections.mjs";
import { randomUUID } from "node:crypto";
import { schema, filmServices, translate } from "../pm-production.js";
import { modules } from "../erp-model.js";
import { AuthServiceError } from "./auth/supabase.mjs";
import { moduleGrantOptions, writableMatrixModules } from "./rbac.mjs";
import { formats, productionMetrics, weekStart } from "./project-production.mjs";
import { operationTaskKinds, operationTaskStatuses, operationTaskPriorities } from "./operation-task.mjs";
import { personnelContractDates } from "./personnel-contract.mjs";

const fail = (status, message) => { throw new AuthServiceError(status, message); };
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const date = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const validProject = s => typeof s === "string" && /^[\w-]{1,180}$/.test(s);
const todayWib = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Jakarta"});
const contractEndDate = expiresAt => new Date(Date.parse(expiresAt) - 1)
  .toLocaleDateString("sv-SE",{timeZone:"Asia/Jakarta"});
const taskCols = "id,manager_id,member_id,project_id,project_name,job,responsibility,due_date,progress";
const operationCols = "id,kind,title,status,party,due_date,notes,project_id,revision";
const operationTaskCols = operationCols + ",task_priority,task_points,task_assignee_id,task_start_date";
const operationPath = "erp_work_items?module=eq.operations";
const cashAdvanceColumns = "id,member_id,amount_rupiah,purpose,status,created_at";
const sharedRecordModules = ["sales","finance","technology"];
const protectedSalesStatuses = ["Disetujui","Dikirim","Menang"];
const sharedRecordCols = "id,kind,title,status,party,due_date,amount,paid,notes,revision,project_id,source_id,lines";

export function workService({client,auth}, session) {
  const ceo = session.user.accountType === "super_admin";
  const db = (path, opts) => client.request("/rest/v1/"+path,{...opts,token:session.token});
  const ownerOnly = () => { if (!ceo) fail(403,"Hanya superuser dapat melakukan tindakan ini."); };
  const permit = (module,project,edit) => auth.authorize(session,module,project,edit);
  const owner = session.user.id;
  const teamRequest = body => client.request("/functions/v1/pm-team", {
    method:"POST",token:session.token,localTeamOrigin:true,body
  });
  async function teamAccounts() {
    const {accounts} = await teamRequest({action:"list"});
    return accounts;
  }
  async function list(path) {
    const all=[];
    for(let offset=0;;offset+=200){
      const rows=await db(path+"&limit=200&offset="+offset);
      all.push(...rows);
      if(rows.length<200)return all;
    }
  }
  const jobDesks = () => list("erp_job_desks?select=id,name&order=name,id");

  async function writeJobDesk(body) {
    ownerOnly();
    const {action,id,previous} = body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const creating = action === "job-desk-create";
    const deleting = action === "job-desk-delete";
    if ((!creating && (typeof id !== "string" || !uuid.test(id) || typeof previous !== "string" ||
      !previous || previous.length > 180)) || (!deleting && (!name || name.length > 180))) {
      fail(400,"Periksa nama Job desk.");
    }
    const path = creating ? "erp_job_desks" :
      "erp_job_desks?" + new URLSearchParams({id:"eq."+id,name:"eq."+previous});
    let saved;
    try {
      saved = await db(path,{
        method: creating ? "POST" : deleting ? "DELETE" : "PATCH",
        representation:true,
        ...(deleting ? {} : {body:{name}})
      });
    } catch (error) {
      if (error.status === 409) fail(409,"Nama Job desk sudah digunakan.");
      throw error;
    }
    if (!saved?.length) fail(409,"Job desk sudah berubah. Muat ulang halaman.");
    return {jobDesk:saved[0]};
  }
  async function personnel({includeManager=false}={}) {
    let manager=owner, canEdit=ceo;
    if(!ceo){
      await permit("hr",null,false);
      const grants=await db("erp_module_grants?select=manager_id,can_edit&module=eq.hr&project_id=eq.");
      if(new Set(grants.map(g=>g.manager_id)).size!==1)fail(403,"Cakupan HR tidak tersedia.");
      manager=grants[0].manager_id; canEdit=grants.some(g=>g.can_edit);
    }
    const [doc]=await db("project_studio_documents?document=eq.team&owner_id=eq."+manager+"&select=payload,revision");
    const members=doc?.payload||[];
    return {team:members.map(({id,name,contract,job,contractStart,contractEnd})=>({id,name,contract,job,contractStart,contractEnd})),teamRevision:doc?.revision||0,ceo,grants:[{module:"hr",project_id:"",can_edit:canEdit}],...(includeManager?{manager}:{})};
  }
  async function readCashAdvances() {
    const {team,manager,grants} = await personnel({includeManager:true});
    const rows = await list("erp_cash_advances?select="+cashAdvanceColumns+"&manager_id=eq."+manager+"&order=created_at.desc,id.desc");
    return {rows,people:team.map(({id,name})=>({id,name})),canSubmit:grants[0].can_edit,canDecide:ceo};
  }

  async function submitCashAdvance({id,member,amount,purpose}) {
    const {manager,team,grants} = await personnel({includeManager:true});
    if (!grants[0].can_edit) fail(403,"Perlu izin edit HR.");
    if (typeof id!=="string" || !uuid.test(id) || !team.some(person=>person.id===member) ||
      !Number.isSafeInteger(amount) || amount<1 || amount>999999999999 ||
      typeof purpose!=="string" || !purpose.trim() || purpose.trim().length>2000) {
      fail(400,"Pilih personel dan isi nominal serta keperluan yang valid.");
    }
    const description = purpose.trim();
    let saved;
    try {
      [saved] = await db("erp_cash_advances?select="+cashAdvanceColumns,{method:"POST",representation:true,
        body:{id,manager_id:manager,member_id:member,amount_rupiah:amount,purpose:description}});
    } catch(error) {
      if (error.status!==409) throw error;
      [saved] = await db("erp_cash_advances?select="+cashAdvanceColumns+"&id=eq."+id+
        "&manager_id=eq."+manager+"&requested_by=eq."+owner);
      if (saved?.member_id!==member || saved?.amount_rupiah!==amount || saved?.purpose!==description) throw error;
    }
    if (!saved) fail(409,"Pengajuan belum tersimpan. Coba lagi.");
    return {request:saved};
  }

  async function decideCashAdvance({id,status}) {
    ownerOnly();
    if (typeof id!=="string" || !uuid.test(id) || !["approved","rejected"].includes(status)) fail(400,"Keputusan tidak valid.");
    const [saved] = await db("erp_cash_advances?select="+cashAdvanceColumns+"&id=eq."+id+
      "&manager_id=eq."+owner+"&status=eq.pending",{method:"PATCH",representation:true,body:{status}});
    if (!saved) fail(409,"Pengajuan sudah diputuskan atau tidak tersedia. Muat ulang halaman.");
    return {request:saved};
  }
  const studioPath = "project_studio_documents?document=eq.studio&owner_id=eq."+owner;
  const readStudio = async () => (await db(studioPath+"&select=payload,revision"))[0];
  async function projects(doc) {
    doc ??= await readStudio();
    const clients = new Map((doc?.payload?.clients || []).map(client => [client.id, client.name]));
    return (doc?.payload?.clientProjects||[]).filter(row=>!row.archivedAt).map(row=>({
      id:row.id, name:row.name, clientId:row.clientId, client:clients.get(row.clientId) || row.client, format:row.Format || row.format,
      start:row.start, end:row.end, status:projectStatus(row), service:row.service,
      model:row["Model bisnis"], pic:row.PIC, category:row.filmCategory,
      units:row["Target unit"], minutes:row["Menit per unit"], value:row.value,
      brief:row.Brief || row.brief, canApprove:isProjectDraft(row)
    }));
  }
  const projectStatus = row => row.Status || row.status || (row.confirmed ? "Aktif" : "Draft");
  const isProjectDraft = row => projectStatus(row) === "Draft";
  const productionPath = "project_studio_documents?document=eq.production&owner_id=eq."+owner;
  const readProduction = async () => (await db(productionPath+"&select=payload,revision"))[0];
  function productionOverview(saved, scope) {
    const registers = scope?.registers || {};
    const kinds=[...projectSections,...Object.values(moduleSections).flat()];
    const summaries=Object.fromEntries(kinds.map(kind=>[kind,(kind==="Progress & QC"?scope?.plans||[]:registers[kind]||[]).map((row,index)=>{
      const entry=translate(kind,row);
      return {id:row.id||index,cells:schema[kind].cols.map(column=>typeof entry[column]==="object"?entry[column]?.name??null:entry[column]??null)};
    })]));
    return {
      summaries,
      assets: (registers.Asset || []).map(row=>({ id:row.id, name:row["Nama aset"], category:row.Kategori,
        type:row.Subkategori, version:row.Versi, status:row["Asset lock"] })),
      episodes:(scope?.units || []).map(row=>({ id:row.id, title:row.title || row.Episode,
        stage:row.stage || row.Tahap, due:row.due || row.Tenggat, lockDate:row.lockDate, runtime:row.runtime })),
      clips:(registers["Video Generated"] || []).length,
      finals:(registers["1 Minuted Final"] || []).length,
      documents:(saved?.documents || []).map(row=>({ id:row.id, name:row.name,
        type:row.Jenis || row.type, version:row.Versi || row.version }))
    };
  }
  async function dashboardMetrics(project, settings, scope, people) {
    let budget = null;
    try {
      await permit("finance",project,false);
      const rows=await list("erp_work_items?select=kind,amount&module=eq.finance&project_id=eq."+project+"&status=eq.Terbit&kind=in.(Anggaran,Biaya)&order=id");
      const financeBudgets=rows.filter(row=>row.kind==="Anggaran");
      const sum = (items,field) => items.reduce((total,item)=>total+(Number(item[field])||0),0);
      const registers=ceo ? scope?.registers : null;
      const approved=(registers?.Anggaran || []).filter(row=>row.Status==="Disetujui");
      if(approved.length) {
        const version=Math.max(...approved.map(row=>Number(row["Versi baseline"])||0));
        const baseline=approved.filter(row=>(Number(row["Versi baseline"])||0)===version)
          .reduce((total,row)=>total+(Number(row["Jumlah unit"])||0)*(Number(row.Tarif)||0),0);
        const actual=registers["Biaya aktual"] || [];
        const remainingCommitments=(registers.Komitmen || []).reduce((total,row)=>total+Math.max(0,
          (Number(row["Nilai komitmen"])||0)-sum(actual.filter(cost=>row.id&&cost["Komitmen terkait"]===row.id),"Biaya dibukukan")),0);
        budget={remaining:baseline-sum(actual,"Biaya dibukukan")-remainingCommitments,source:"Baseline disetujui"};
      } else if(financeBudgets.length) {
        budget={remaining:sum(financeBudgets,"amount")-sum(rows.filter(row=>row.kind==="Biaya"),"amount"),source:"Finance"};
      } else {
        const compute=ceo ? scope?.compute || [] : [];
        const computeBudgets=compute.filter(row=>row.kind==="Anggaran");
        budget={remaining:computeBudgets.length ? sum(computeBudgets,"cost")-sum(compute.filter(row=>row.kind==="Pemakaian"),"cost") : null,
          source:computeBudgets.length ? "Compute & biaya" : "Finance"};
      }
    } catch(error) {
      if(error.status!==403) budget={unavailable:true};
    }
    return {...productionMetrics(settings,scope,people),budget};
  }
  async function employeeScope() {
    const [accounts,grants]=await Promise.all([
      db("pm_team_accounts?select=manager_id,member_id,starts_at,expires_at&user_id=eq."+owner),
      list("erp_module_grants?select=manager_id,member_id,project_id,can_edit,expires_on,project_role,project_label&module=eq.project&order=id")
    ]);
    const today=todayWib(), now=Date.now();
    return grants.filter(g=>g.project_id && g.expires_on>=today && accounts.some(a=>a.manager_id===g.manager_id &&
      a.member_id===g.member_id && Date.parse(a.starts_at)<=now && now<Date.parse(a.expires_at)));
  }
  const matches=(g,t)=>g.manager_id===t.manager_id && g.project_id===t.project_id && (g.member_id===t.member_id || ["manager","approver","viewer"].includes(g.project_role));
  async function read(area,project){
    if(area==="dashboard-notes"){
      await permit("dashboard",null,false);
      return db("erp_dashboard_notes?select=id,title,notes,revision&order=created_at.desc,id&limit=20");
    }
    if(area==="operations"||area==="operation-tasks")return readOperations(project,area==="operation-tasks");
    if(area==="cash-advances")return readCashAdvances();
    if(area==="job-desks"){ownerOnly();return jobDesks();}
    if(area==="hr"){
      const roster=await personnel();
      return {...roster,jobDesks:await jobDesks()};
    }
    if(area==="accounts"){ownerOnly();return personnel();}
    if(area==="access-options" || area==="permissions"){
      ownerOnly();
      const [roster, available, accounts] = await Promise.all([
        personnel(), projects(), teamAccounts()
      ]);
      const accountsByMember = new Map(accounts.map(account => [account.member_id, account]));
      const members = roster.team.filter(member => accountsByMember.has(member.id));
      const options = {
        members: members.map(({ id, name }) => ({ id, name })),
        projects: available.map(({ id, name }) => ({ id, name }))
      };
      if (area === "access-options") return options;
      const today = todayWib();
      const grants = await list("erp_module_grants?select=member_id,module,project_id,project_label,can_edit,project_role&manager_id=eq." +
        owner + "&expires_on=gte." + today + "&order=id");
      return {
        ...options,
        members: options.members.map(member => {
          const account = accountsByMember.get(member.id);
          const expires = contractEndDate(account.expires_at);
          return {...member, username:account.username, canGrant:date(expires) && expires >= today};
        }),
        grants: grants.filter(grant => members.some(member => member.id === grant.member_id))
      };
    }
    if(area!=="project")fail(400,"Halaman tidak dikenal.");
    if(session.user.accountType==="website_admin")fail(403,"Akses ditolak.");
    if(project){
      if(!validProject(project))fail(400,"Proyek tidak valid.");
      await permit("project",project,false);
    }
    const scope=ceo?[]:await employeeScope();
    const visible=await list("erp_project_tasks?select="+taskCols+"&order=due_date,id"+
      (project?"&project_id=eq."+project:"")+(ceo?"&manager_id=eq."+owner:""));
    const studio=ceo?await readStudio():null;
    const archived = new Set((studio?.payload?.clientProjects || []).filter(row=>row.archivedAt).map(row=>row.id));
    const tasks=(ceo?visible.filter(task=>!archived.has(task.project_id)):visible.filter(task=>scope.some(grant=>matches(grant,task))))
      .map(task=>({...task,canEdit:ceo||scope.some(grant=>grant.can_edit&&matches(grant,task))}));
    const assigned = new Map(scope.filter(g=>!project||g.project_id===project)
      .map(g=>[g.project_id,{id:g.project_id,name:g.project_label||"Proyek "+g.project_id}]));
    for (const task of tasks) if(task.project_name) {
      assigned.set(task.project_id,{id:task.project_id,name:task.project_name});
    }
    const available=ceo?await projects(studio):Array.from(assigned.values());
    if(ceo && project&&!available.some(p=>p.id===project))fail(404,"Proyek tidak ditemukan.");
    const grants=ceo&&project?await list("erp_module_grants?select=id,member_id,can_edit,expires_on,project_role&module=eq.project&manager_id=eq."+owner+"&project_id=eq."+project+"&order=id"):[];
    const projectManager=scope.some(grant=>grant.project_id===project&&grant.project_role==="manager");
    const projectReader=scope.some(grant=>grant.project_id===project&&["approver","viewer"].includes(grant.project_role));
    const [team,production,projectJobs]=ceo ? await Promise.all([
      personnel().then(result=>result.team), project ? readProduction() : null, project ? jobDesks() : []
    ]) : [[],null,[]];
    const saved=ceo && project ? studio?.payload?.clientProjects?.find(row=>row.id===project) : null;
    const scopes=production?.payload?.clientProduction || {};
    const productionScope=Object.hasOwn(scopes,project)?scopes[project]:undefined;
    let overview=saved ? productionOverview(saved,productionScope) : null;
    let dashboard=saved ? await dashboardMetrics(project,saved,productionScope,team) : null;
    if(projectManager||projectReader) {
      try {
        const metrics=await db("rpc/erp_project_production_metrics",{method:"POST",body:{project_key:project}});
        if(metrics) dashboard=await dashboardMetrics(project,metrics.project,metrics,[]);
      } catch {
        dashboard={unavailable:true};
      }
    }
    if(projectReader){
      const snapshot=await db("rpc/erp_project_studio",{method:"POST",body:{project_key:project,operation:"read"}});
      const {Episode,...registers}=snapshot.rows;
      overview=productionOverview({id:project,name:snapshot.project.name,format:snapshot.project.format},{units:Episode,registers});
    }
    const clients=ceo&&!project ? (studio?.payload?.clients || [])
      .filter(row=>!row.Peran||row.Peran==="Client")
      .map(({id,name})=>({id,name})) : [];
    return {ceo,projects:available,team,tasks,grants,projectManager,projectReader,overview,dashboard,clients,jobDesks:projectJobs,...(ceo?{studioRevision:studio?.revision ?? 0}:{})};
  }
  async function readOperations(project,tasks) {
    if(tasks)project=null;
    if(project!==null&&project!==undefined&&!validProject(project))fail(400,"Proyek tidak valid.");
    await permit("operations",project??null,false);
    const scope=tasks?"&project_id=eq.":project?"&project_id=eq."+project:"";
    const [items,grants,available]=await Promise.all([
      list(operationPath+"&select="+(tasks?operationTaskCols:operationCols)+scope+
        "&kind=in.("+(tasks?operationTaskKinds:modules.operations.kinds).join(",")+")&order=created_at.desc,id"),
      ceo?[]:list("erp_module_grants?select=project_id&module=eq.operations&can_edit=eq.true&order=id"),
      ceo&&!project&&!tasks?projects():[]
    ]);
    const canEdit=projectId=>ceo||grants.some(grant=>!grant.project_id||grant.project_id===projectId);
    const people=tasks&&canEdit("")?await operationTaskPeople():[];
    return {canCreate:canEdit(project||""),projects:available.map(({id,name})=>({id,name})),
      ...(tasks?{people}:{}),
      items:items.filter(item=>(tasks?operationTaskKinds:modules.operations.kinds).includes(item.kind))
        .map(item=>({...item,canEdit:canEdit(item.project_id)}))};
  }
  const operationTaskPeople = () => list("rpc/erp_operations_task_people?order=name,id");

  async function writeOperation(body) {
    const {id,action,status,revision}=body;
    const creating=action.endsWith("-create");
    const moving=action.endsWith("-move");
    const tasks=action.startsWith("operation-task-");
    const kinds=tasks?operationTaskKinds:modules.operations.kinds;
    const columns=tasks?operationTaskCols:operationCols;
    if(typeof id!=="string"||!uuid.test(id)||!(tasks?operationTaskStatuses:modules.operations.statuses).includes(status)||
      (!creating&&(!Number.isSafeInteger(revision)||revision<1)))fail(400,"Periksa status atau versi catatan.");
    const path=operationPath+"&id=eq."+id+"&kind=in.("+kinds.join(",")+")"+(tasks?"&project_id=eq.":"");
    let project=tasks?"":body.project??"";
    if(tasks)await permit("operations",null,true);
    let current;
    if(!creating) {
      [current]=await db(path+"&select=project_id,kind"+(tasks?",task_assignee_id,task_start_date,party":""));
      if(!current||!kinds.includes(current.kind))fail(404,"Catatan tidak ditemukan.");
      project=current.project_id;
    }
    if(project!==""&&!validProject(project))fail(400,"Proyek tidak valid.");
    if(!tasks)await permit("operations",project||null,true);
    if(creating&&ceo&&project&&!(await projects()).some(item=>item.id===project))fail(404,"Proyek tidak ditemukan.");
    const values={status};
    if(!moving) {
      const {title,party,notes,due_date}=body;
      if(typeof title!=="string"||!title.trim()||title.length>180||typeof party!=="string"||party.length>180||
        typeof notes!=="string"||notes.length>4000||(due_date!==null&&!date(due_date)))fail(400,"Periksa isian catatan.");
      Object.assign(values,{title:title.trim(),party:party.trim(),notes:notes.trim(),due_date});
      if(tasks) {
        const {task_priority,task_points,task_assignee_id,task_start_date}=body;
        if(!operationTaskPriorities.includes(task_priority)||!Number.isSafeInteger(task_points)||
          task_points<0||task_points>999)fail(400,"Periksa prioritas dan estimasi poin.");
        Object.assign(values,{task_priority,task_points});
        const start=task_start_date===undefined?current?.task_start_date??null:task_start_date;
        if ((start!==null&&!date(start)) || (start&&due_date&&due_date<start))
          fail(400,"Tanggal selesai minimal sama dengan tanggal mulai.");
        if (task_start_date!==undefined) values.task_start_date=start;
        if (task_assignee_id!==undefined) {
          if (task_assignee_id!==null&&(typeof task_assignee_id!=="string"||!uuid.test(task_assignee_id)))
            fail(400,"Pilih PIC dari direktori HR.");
          const assigned=task_assignee_id&&task_assignee_id!==current?.task_assignee_id
            ? (await operationTaskPeople()).find(person=>person.id===task_assignee_id):null;
          if (task_assignee_id&&task_assignee_id!==current?.task_assignee_id&&!assigned)
            fail(400,"PIC tidak ditemukan di direktori HR.");
          values.task_assignee_id=task_assignee_id;
          values.party=task_assignee_id?(assigned?.name??current.party):"";
        } else if (current?.task_assignee_id) values.party=current.party;
      }
    }
    if(creating&&!kinds.includes(body.kind))fail(400,"Pilih jenis catatan.");
    const saved=creating
      ? await db("erp_work_items?select="+columns,{method:"POST",representation:true,
        body:{...values,id,module:"operations",kind:body.kind,project_id:project}})
      : await db(path+"&revision=eq."+revision+"&select="+columns,{method:"PATCH",representation:true,body:values});
    if(!saved?.length)fail(409,"Catatan berubah atau akses berakhir. Muat ulang papan.");
    return {...saved[0],canEdit:true};
  }
  async function saveWeeklyTarget({project,format,week,minutes,units}) {
    ownerOnly();
    const selectedFormat=formats.find(item=>item.id===format);
    if (!validProject(project) || !selectedFormat || !date(week) ||
        typeof minutes!=="number" || !Number.isFinite(minutes) || minutes<0 ||
        !Number.isSafeInteger(units) || units<0) fail(400,"Periksa minggu, format, dan jumlah target.");
    if (!(await projects()).some(item=>item.id===project)) fail(404,"Proyek tidak ditemukan.");
    const doc=await readProduction();
    const payload=doc?.payload || {};
    const scopes=payload.clientProduction || {};
    const scope=Object.hasOwn(scopes,project)?scopes[project]:{};
    const plans=scope.plans || [];
    const monday=weekStart(week);
    const matches=plan=>{
      const day=plan.week || plan["Awal minggu"];
      const type=plan.format || plan.Format;
      return (type===format||type===selectedFormat.name+" · "+selectedFormat.ratio) &&
        date(day) && weekStart(day)===monday;
    };
    const previous=plans.find(matches);
    const entry={...previous,id:previous?.id || randomUUID(),"Target minggu":"Minggu "+monday,format,week:monday,minutes,units};
    const next={...payload,clientProduction:{...scopes,[project]:{...scope,plans:[...plans.filter(plan=>!matches(plan)),entry]}}};
    const saved=doc ? await db(productionPath+"&revision=eq."+doc.revision,{method:"PATCH",representation:true,
      body:{payload:next,revision:doc.revision+1}}) : await db("project_studio_documents",{method:"POST",representation:true,
      body:{owner_id:owner,document:"production",payload:next}});
    if (!saved?.length) fail(409,"Data produksi berubah. Coba simpan kembali.");
    return {ok:true};
  }
  async function saveStudioRecord(body) {
    ownerOnly();
    const { id, fields } = body;
    const clientRecord=body.action==="client-create";
    const updating=body.action==="project-update";
    if ((updating ? !validProject(id) : typeof id !== "string" || !uuid.test(id)) ||
        !fields || typeof fields !== "object") fail(400,"Data tidak valid.");
    const doc=await readStudio();
    const payload=doc?.payload || {};
    const key=clientRecord?"clients":"clientProjects";
    const rows=payload[key] || [];
    // Same submission can be retried without creating a duplicate.
    const previous=rows.find(row=>row.id===id);
    if (!updating && previous && !previous.archivedAt) return {id};
    if (previous?.archivedAt || (updating && !previous)) fail(404,"Proyek tidak ditemukan.");
    if (updating && body.revision!==doc.revision) fail(409,"Data proyek berubah. Muat ulang halaman.");
    const text=(name,max=180)=>{
      const value=fields[name] ?? "";
      if(typeof value!=="string" || value.length>max)fail(400,"Periksa kolom "+name+".");
      return value.trim();
    };
    const name=text("Nama");
    if(!name)fail(400,"Nama wajib diisi.");
    let record;
    if(clientRecord){
      record={id,name,Peran:"Client","Kontak utama":text("Kontak utama"),"Email / telepon":text("Email / telepon")};
    } else {
      const clientId=text("Klien"), category=text("Kategori film"), service=text("Jenis film"), format=text("Format");
      const client=(payload.clients || []).find(row=>row.id===clientId&&(!row.Peran||row.Peran==="Client"));
      const choice=label=>schema.Proyek.fields.find(([name])=>name===label)[1];
      const model=text("Model bisnis");
      const legacyClient=updating && clientId===(previous.clientId || "") && previous.client;
      const legacyType=updating && category===(previous.filmCategory || "") && service===(previous.service || "");
      const legacyFormat=updating && format===(previous.Format || previous.format || "");
      if((!client&&!legacyClient)||(!legacyType&&(!Object.hasOwn(filmServices,category)||!filmServices[category].includes(service)))||
         (!legacyFormat&&!choice("Format").includes(format))||
         (model&&!choice("Model bisnis").includes(model)))fail(400,"Pilih klien, jenis film, dan format yang valid.");
      const pic=text("PIC"), start=text("Mulai"), end=text("Tenggat");
      if(pic&&(!updating||pic!==previous.PIC)&&!(await personnel()).team.some(member=>member.id===pic))fail(400,"Pilih PIC dari direktori HR.");
      if((start&&!date(start))||(end&&!date(end))||(start&&end&&start>end))fail(400,"Periksa jadwal proyek.");
      const units=fields["Target unit"], minutes=fields["Menit per unit"], contract=fields["Nilai kontrak"] ?? 0;
      if(((!Number.isSafeInteger(units)||units<1)&&!(updating&&units===previous["Target unit"]))||
         ((!Number.isFinite(minutes)||minutes<=0)&&!(updating&&minutes===previous["Menit per unit"]))||
         !Number.isFinite(contract)||contract<0)fail(400,"Periksa target produksi dan nilai kontrak.");
      record={...translate("Proyek",{Nama:name,Klien:clientId,"Model bisnis":model,"Kategori film":category,
        "Jenis film":service,Format:format,"Target unit":units,"Menit per unit":minutes,"Nilai kontrak":contract,
        PIC:pic,Mulai:start,Tenggat:end,Brief:text("Brief",10000)},true),
        id,client:client?.name || legacyClient};
      record=updating?{...previous,...record}:{...record,Status:"Draft",confirmed:false,documents:[]};
    }
    const next={...payload,[key]:updating?rows.map(row=>row.id===id?record:row):[...rows,record]};
    await saveStudio(doc,next);
    return {id};
  }
  async function saveStudio(doc,next) {
    const saved=doc?await db(studioPath+"&revision=eq."+doc.revision,{method:"PATCH",representation:true,
      body:{payload:next,revision:doc.revision+1}}):await db("project_studio_documents",{method:"POST",representation:true,
      body:{owner_id:owner,document:"studio",payload:next}});
    if(!saved?.length)fail(409,"Data berubah. Coba simpan kembali.");
  }
  async function changeProjectStatus({action,id,revision}) {
    ownerOnly();
    if(!validProject(id))fail(400,"Proyek tidak valid.");
    const doc=await readStudio();
    const rows=doc?.payload?.clientProjects || [];
    const previous=rows.find(row=>row.id===id);
    if(!previous)fail(404,"Proyek tidak ditemukan.");
    const removing=action==="project-delete";
    if(removing && previous.archivedAt)return {id};
    if(previous.archivedAt)fail(404,"Proyek tidak ditemukan.");
    if(!removing && !isProjectDraft(previous)) {
      if(previous.confirmed && projectStatus(previous)==="Aktif")return {id};
      fail(409,"Hanya proyek Draft yang bisa disetujui.");
    }
    if(revision!==doc.revision)fail(409,"Data proyek berubah. Muat ulang halaman.");
    const change=removing?{archivedAt:new Date().toISOString()}:{Status:"Aktif",status:"Aktif",confirmed:true};
    await saveStudio(doc,{...doc.payload,clientProjects:rows.map(row=>row.id===id?{...row,...change}:row)});
    return {id};
  }
  async function grantAccess({ module = "project", project = "", member, expires, edit, role = "member" }) {
    ownerOnly();
    const options = moduleGrantOptions(module);
    if (!options || typeof member !== "string" || !uuid.test(member) || !date(expires) || expires < todayWib() ||
        typeof edit !== "boolean" || (edit && !options.canEdit) ||
        !["member","manager","approver","viewer"].includes(role) || (["manager","approver","viewer"].includes(role) && !options.projectRequired) ||
        (options.projectRequired ? !validProject(project) : project !== "")) {
      fail(400,"Periksa modul, cakupan, izin, dan tanggal akhir akses.");
    }
    const selected = options.projectRequired ? (await projects()).find(item => item.id === project) : null;
    if (options.projectRequired && !selected) fail(404,"Proyek tidak ditemukan.");
    if (!(await personnel()).team.some(item => item.id === member)) fail(400,"Pilih anggota dari HR.");
    if (!(await teamAccounts()).some(account => account.member_id === member)) fail(400,"Personel belum memiliki akun ERP.");
    await db("erp_module_grants?on_conflict=manager_id,member_id,module,project_id",{method:"POST",merge:true,
      body:{manager_id:owner,member_id:member,module,project_id:project,expires_on:expires,can_edit:["approver","viewer"].includes(role)?false:edit,
        project_role:role,project_label:selected?.name ?? null}});
    return {ok:true};
  }
  async function toggleModuleAccess({member,module,project="",enabled}) {
    ownerOnly();
    const options = moduleGrantOptions(module);
    if (!options || typeof member !== "string" || !uuid.test(member) || typeof enabled !== "boolean" ||
        (project !== "" && !validProject(project)) || (enabled && options.projectRequired !== (project !== ""))) {
      fail(400,"Periksa pengguna, modul, dan proyek.");
    }
    const account = (await teamAccounts()).find(row => row.member_id === member);
    if (!account) fail(404,"Akun ERP tidak ditemukan.");
    const scope = "erp_module_grants?manager_id=eq."+owner+"&member_id=eq."+member+"&module=eq."+module+"&project_id=eq."+project;
    if (!enabled) {
      await db(scope,{method:"DELETE"});
      return {enabled:false};
    }
    const today = todayWib();
    const expires = contractEndDate(account.expires_at);
    if (!date(expires) || expires < today) fail(400,"Kontrak akun telah berakhir.");
    const selected = options.projectRequired ? (await projects()).find(item => item.id === project) : null;
    if (options.projectRequired && !selected) fail(404,"Proyek tidak ditemukan.");
    const access = {expires_on:expires,can_edit:false,project_role:"member",project_label:selected?.name ?? null};
    const renewed = await db(scope+"&expires_on=lt."+today,{method:"PATCH",representation:true,body:access});
    if (!renewed?.length) {
      await db("erp_module_grants?on_conflict=manager_id,member_id,module,project_id",{
        method:"POST",ignoreDuplicates:true,body:{...access,manager_id:owner,member_id:member,module,project_id:project}
      });
    }
    return {enabled:true};
  }
  async function toggleModuleWrite({member,module,project="",enabled}) {
    ownerOnly();
    if (!writableMatrixModules.includes(module) || typeof member !== "string" || !uuid.test(member) ||
        typeof enabled !== "boolean" || (project !== "" && !validProject(project)) ||
        (module === "project" && project === "") || (["hr","dashboard"].includes(module) && project !== "")) {
      fail(400,"Periksa pengguna, modul, dan proyek.");
    }
    const today = todayWib();
    if (enabled) {
      const account = (await teamAccounts()).find(row => row.member_id === member);
      if (!account) fail(404,"Akun ERP tidak ditemukan.");
      const expires = contractEndDate(account.expires_at);
      if (!date(expires) || expires < today) fail(400,"Kontrak akun telah berakhir.");
      if (module === "project" && !(await projects()).some(item=>item.id===project)) fail(404,"Proyek tidak ditemukan.");
    }
    const scope = "erp_module_grants?manager_id=eq."+owner+"&member_id=eq."+member+"&module=eq."+module+
      "&project_id=eq."+project+"&expires_on=gte."+today+"&select=can_edit";
    const [saved] = await db(scope,{method:"PATCH",representation:true,body:{can_edit:enabled}});
    if (!saved) fail(409,"Izin baca belum tersedia atau sudah berakhir. Muat ulang matriks.");
    return {canEdit:saved.can_edit};
  }
  async function saveSharedRecord(body) {
    const {id,module,title,notes,revision}=body;
    const creating=revision===undefined;
    if(typeof id!=="string"||!uuid.test(id)||(!creating&&(!Number.isSafeInteger(revision)||revision<1))||
      typeof title!=="string"||!title.trim()||title.trim().length>180||typeof notes!=="string"||notes.length>4000)
      fail(400,"Periksa judul, catatan, dan versi data.");
    const values={title:title.trim(),notes:notes.trim()};
    if(module==="dashboard"){
      await permit("dashboard",null,true);
      const columns="select=id,title,notes,revision";
      const saved=creating?
        await db("erp_dashboard_notes?"+columns,{method:"POST",representation:true,body:{id,...values}}):
        await db("erp_dashboard_notes?id=eq."+id+"&revision=eq."+revision+"&"+columns,
          {method:"PATCH",representation:true,body:{...values,revision:revision+1}});
      if(!saved?.length)fail(409,"Catatan berubah. Muat ulang halaman.");
      return saved[0];
    }
    if(!sharedRecordModules.includes(module))fail(400,"Modul tidak valid.");
    const path="erp_work_items?module=eq."+module+"&id=eq."+id;
    const [current]=creating?[]:await db(path+"&select="+sharedRecordCols);
    if(!creating&&!current)fail(404,"Catatan tidak ditemukan.");
    const scope=current?.project_id??body.project??"";
    if(scope!==""&&!validProject(scope))fail(400,"Proyek tidak valid.");
    await permit(module,scope||null,true);
    const {status,party,due_date}=body;
    const kind=current?.kind??body.kind;
    if(!modules[module].kinds.includes(kind)||!modules[module].statuses.includes(status)||
      typeof party!=="string"||party.length>180||(due_date!==null&&!date(due_date)))
      fail(400,"Periksa jenis, status, dan tenggat.");
    if(module==="sales"&&!ceo&&[status,current?.status].some(value=>protectedSalesStatuses.includes(value)))
      fail(403,"Persetujuan komersial memerlukan superuser.");
    Object.assign(values,{status,due_date});
    if(!current?.source_id)values.party=party.trim();
    if(module!=="technology"){
      const amount=current?.source_id||current?.lines?.length?Number(current.amount):body.amount;
      const paid=kind==="Invoice"?body.paid:0;
      if(![amount,paid].every(value=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=999999999999)||
        paid>amount)fail(400,"Periksa nilai dan pembayaran.");
      if(!current?.source_id&&!current?.lines?.length)values.amount=amount;
      if(kind==="Invoice")values.paid=paid;
    }
    const saved=creating?
      await db("erp_work_items?select="+sharedRecordCols,{method:"POST",representation:true,body:{id,module,kind,project_id:scope,...values}}):
      await db(path+"&revision=eq."+revision+"&select="+sharedRecordCols,{method:"PATCH",representation:true,body:values});
    if(!saved?.length)fail(409,"Catatan berubah. Muat ulang halaman.");
    return saved[0];
  }
  async function write(body){
    if(!body||typeof body!=="object")fail(400,"Data tidak valid.");
    if(body.action==="shared-record-save")return saveSharedRecord(body);
    if(body.action==="cash-advance-submit")return submitCashAdvance(body);
    if(body.action==="cash-advance-decide")return decideCashAdvance(body);
    if(["job-desk-create","job-desk-edit","job-desk-delete"].includes(body.action))return writeJobDesk(body);
    if(["operation-create","operation-edit","operation-move","operation-task-create","operation-task-edit","operation-task-move"].includes(body.action))return writeOperation(body);
    if(body.action==="production-weekly-target")return saveWeeklyTarget(body);
    if (["project-create","client-create","project-update"].includes(body.action)) return saveStudioRecord(body);
    if (["project-delete","project-approve"].includes(body.action)) return changeProjectStatus(body);
    if(body.action==="grant") return grantAccess({...body,role:body.role ?? "member"});
    if(body.action==="toggle-module-access") return toggleModuleAccess(body);
    if(body.action==="toggle-module-write") return toggleModuleWrite(body);
    if(body.action==="revoke-access"){
      ownerOnly();
      if(typeof body.id !== "string" || !uuid.test(body.id)) fail(400,"Identitas izin tidak valid.");
      const removed = await db("erp_module_grants?id=eq."+body.id+"&manager_id=eq."+owner,
        {method:"DELETE",representation:true});
      if(!removed?.length) fail(404,"Izin tidak ditemukan.");
      return {ok:true};
    }
    if(body.action==="personnel"){
      const roster=await personnel();
      if(!roster.ceo&&!roster.grants[0].can_edit)fail(403,"Perlu izin edit HR.");
      const {name,job,contract,revision,id}=body;
      if(typeof name!=="string"||!name.trim()||name.length>180||typeof job!=="string"||!job||job.length>180||!["3","6","9","12"].includes(contract)||
        !Number.isSafeInteger(revision)||(id&&!uuid.test(id)))fail(400,"Periksa data personel.");
      const dates=personnelContractDates(body);
      if(!dates)fail(400,"Isi tanggal mulai dan akhir kontrak. Tanggal akhir minimal sama dengan tanggal mulai.");
      const existing=roster.team.find(member=>member.id===id);
      if (id && !existing) fail(404,"Personel tidak ditemukan.");
      if (existing?.job!==job && !(await jobDesks()).some(option=>option.name===job))fail(400,"Pilih Job desk yang tersedia.");
      if(!ceo){
        const ok=await db("rpc/erp_hr_save_personnel",{method:"POST",body:{member:id||null,person_name:name.trim(),job,months:Number(contract),expected:revision,
          ...(dates.contractStart?{starts_on:dates.contractStart,ends_on:dates.contractEnd}:{})}});
        if(!ok)fail(409,"Data tim berubah. Muat ulang.");return {ok:true};
      }
      const path="project_studio_documents?owner_id=eq."+owner+"&document=eq.team";
      const [doc]=await db(path+"&select=payload,revision");
      if((doc?.revision||0)!==revision)fail(409,"Data tim berubah. Muat ulang.");
      const rows=doc?.payload||[], old=id&&rows.find(r=>r.id===id);
      if(id&&!old)fail(404,"Personel tidak ditemukan.");
      const member={id:id||randomUUID(),name:name.trim(),job,contract:contract+" bulan",...dates};
      if(old)Object.assign(old,member);else rows.push(member);
      const saved=doc?await db(path+"&revision=eq."+revision,{method:"PATCH",representation:true,body:{payload:rows,revision:revision+1}}):
        await db("project_studio_documents",{method:"POST",representation:true,body:{owner_id:owner,document:"team",payload:rows}});
      if(!saved?.length)fail(409,"Data tim berubah. Muat ulang.");return {ok:true};
    }
    if(body.action==="account"){
      ownerOnly();
      if(!["list","create","credentials","history","reset-password"].includes(body.command))fail(400,"Perintah akun tidak valid.");
      const {memberId,start,username,password,offset}=body;
      if(body.command!=="list"&&!(await personnel()).team.some(m=>m.id===memberId))fail(404,"Personel tidak ditemukan.");
      let projectMembers;
      if (body.project !== undefined) {
        if (!validProject(body.project)) fail(400,"Proyek tidak valid.");
        if ((await readStudio())?.payload?.clientProjects?.some(row=>row.id===body.project&&row.archivedAt)) fail(404,"Proyek tidak ditemukan.");
        const scope = "&manager_id=eq."+owner+"&project_id=eq."+body.project+"&order=id";
        const [tasks,grants] = await Promise.all([
          list("erp_project_tasks?select=member_id"+scope),
          list("erp_module_grants?select=member_id&module=eq.project"+scope)
        ]);
        projectMembers = new Set([...tasks,...grants].map(row=>row.member_id));
        if (body.command!=="list" && !projectMembers.has(memberId)) fail(404,"Personel belum ditugaskan pada proyek ini.");
      }
      const result = await teamRequest(body.command==="reset-password" ? {action:body.command,memberId} :
        {action:body.command,memberId,start,username,password,offset});
      return body.command==="list" && projectMembers ? {accounts:result.accounts.filter(account=>projectMembers.has(account.member_id))} : result;
    }
    const {project,member}=body;
    if(!validProject(project))fail(400,"Proyek tidak valid.");
    if(body.action==="progress"){
      await permit("project",project,true);
      if(ceo&&(await readStudio())?.payload?.clientProjects?.some(row=>row.id===project&&row.archivedAt))fail(404,"Proyek tidak ditemukan.");
      if(!uuid.test(body.id)||![body.progress,body.previous].every(n=>Number.isInteger(n)&&n>=0&&n<=100))fail(400,"Progres tidak valid.");
      // RLS restricts the write to the assigned employee (or the CEO). CAS prevents lost updates.
      let identity="&manager_id=eq."+owner;
      if(!ceo){
        const scope=(await employeeScope()).filter(g=>g.project_id===project&&g.can_edit);
        const [task]=await db("erp_project_tasks?select=manager_id,member_id,project_id&id=eq."+body.id+"&project_id=eq."+project);
        if(!task||!scope.some(g=>matches(g,task)))fail(403,"Tugas tidak dapat diubah.");
        identity="&manager_id=eq."+task.manager_id+"&member_id=eq."+task.member_id;
      }
      const saved=await db("erp_project_tasks?id=eq."+body.id+"&project_id=eq."+project+"&progress=eq."+body.previous+identity,
        {method:"PATCH",representation:true,body:{progress:body.progress}});
      if(!saved?.length)fail(409,"Tugas berubah atau tidak tersedia.");return {ok:true};
    }
    ownerOnly();
    const selected=(await projects()).find(p=>p.id===project);
    if(!selected)fail(404,"Proyek tidak ditemukan.");
    if(body.action==="revoke"&&uuid.test(body.id)){
      await db("erp_module_grants?id=eq."+body.id+"&manager_id=eq."+owner+"&module=eq.project&project_id=eq."+project,{method:"DELETE"});return {ok:true};
    }
    if(!uuid.test(member)||!(await personnel()).team.some(m=>m.id===member))fail(400,"Pilih anggota dari HR.");
    if(body.action==="assign"){
      if(typeof body.responsibility!=="string"||!body.responsibility.trim()||body.responsibility.length>2000||!date(body.due))fail(400,"Lengkapi tugas dan tenggat.");
      if (!(await jobDesks()).some(option=>option.name===body.job))fail(400,"Pilih Job desk yang tersedia.");
      await db("erp_project_tasks",{method:"POST",body:{manager_id:owner,member_id:member,project_id:project,project_name:selected.name,
        responsibility:body.responsibility.trim(),job:body.job,due_date:body.due}});return {ok:true};
    }
    fail(400,"Tindakan tidak valid.");
  }
  return {read,write};
}
