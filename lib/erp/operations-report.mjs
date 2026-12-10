import { AuthServiceError } from "./auth/supabase.mjs";
import { createHash } from "node:crypto";
import { erpFileStorage } from "./cloudeka-storage.mjs";

const fail = (status,message) => { throw new AuthServiceError(status,message); };
const checkColumns = "id,actor_id,actor_name,project_id,checked_in_at,check_in_date";
const meetingColumns = "id,project_id,meeting_type,meeting_date,summary,file_name";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const meetingMaxBytes = 3 * 1024 * 1024;
export const meetingExtensions = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.odt,.png,.jpg,.jpeg";
const extensions = new Set(meetingExtensions.split(","));
const wibDay = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Jakarta"});

export function operationsReport({client,auth,storage=erpFileStorage()},session) {
  const ceo = session.user.accountType === "super_admin";
  const db = (path,opts) => client.request("/rest/v1/"+path,{...opts,token:session.token});
  const authorize = (project,edit=false) => auth.authorize(session,"operations",project||null,edit);

  function projectScope(project) {
    if (project != null && (typeof project!=="string" || !/^[\w-]{1,180}$/.test(project))) fail(400,"Proyek tidak valid.");
    return project||"";
  }
  const scopeFilter = project => project ? "&project_id=eq."+project : "";

  async function checkIns(project) {
    const scope=projectScope(project);
    await authorize(scope);
    const ownFilter=ceo?"":"&actor_id=eq."+session.user.id;
    const [rows,own]=await Promise.all([
      db("erp_operations_check_ins?select="+checkColumns+scopeFilter(scope)+ownFilter+"&order=checked_in_at.desc,id.desc&limit=50"),
      db("erp_operations_check_ins?select=id&project_id=eq."+scope+"&actor_id=eq."+session.user.id+"&check_in_date=eq."+wibDay()+"&limit=1")
    ]);
    return {rows,checkedIn:own.length>0,canSeeTeam:ceo};
  }

  async function checkIn(project) {
    const scope=projectScope(project);
    await authorize(scope);
    const url="erp_operations_check_ins?select="+checkColumns;
    let saved;
    try {
      [saved]=await db(url,{method:"POST",representation:true,body:{project_id:scope}});
    } catch(error) {
      if(error.status!==409)throw error;
      [saved]=await db(url+"&project_id=eq."+scope+"&actor_id=eq."+session.user.id+"&check_in_date=eq."+wibDay());
    }
    if(!saved)fail(409,"Check-in belum tersedia. Coba lagi.");
    return saved;
  }

  async function meetings(project) {
    const scope=projectScope(project);
    await authorize(scope);
    const [rows,canUpload]=await Promise.all([
      db("erp_operations_meetings?select="+meetingColumns+scopeFilter(scope)+"&order=meeting_date.desc,created_at.desc,id.desc&limit=100"),
      authorize(scope,true).then(()=>true).catch(error=>{if(error.status===403)return false;throw error;})
    ]);
    return {rows,canUpload};
  }

  async function addMeeting(project,form) {
    const scope=projectScope(project);
    await authorize(scope,true);
    const id=form.get("id"), type=form.get("meeting_type"), date=form.get("meeting_date"), summary=form.get("summary");
    const file=form.get("file"), filename=file?.name?.trim();
    if(typeof id!=="string"||!uuid.test(id)||!["internal","external"].includes(type)||
      typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
      new Date(date).toISOString().slice(0,10)!==date||date.startsWith("0000-")||
      typeof summary!=="string"||!summary.trim()||summary.trim().length>4000)fail(400,"Periksa jenis, tanggal, dan ringkasan rapat.");
    if(!filename||filename.length>180||/[\x00-\x1f\x7f/\\]/.test(filename)||!extensions.has(filename.slice(filename.lastIndexOf(".")).toLowerCase())||
      !file.size||typeof file.arrayBuffer!=="function")fail(400,"Pilih file notulen yang didukung.");
    if(file.size>meetingMaxBytes)fail(413,"Ukuran file maksimal 3 MB.");
    const bytes=Buffer.from(await file.arrayBuffer());
    const key="erp/reports/"+session.user.id+"/"+id;
    const digest=createHash("sha256").update(bytes).digest("hex");
    const record={id,project_id:scope,meeting_type:type,meeting_date:date,summary:summary.trim(),
      file_name:filename,object_key:key+"/"+digest};
    const lookup="erp_operations_meetings?select="+meetingColumns+",object_key,file_data&id=eq."+id+"&project_id=eq."+scope;
    function matching(previous) {
      return previous&&Object.entries(record).every(([key,value])=>key==="object_key"?
        (previous.object_key===value||(!previous.object_key&&previous.file_data===bytes.toString("base64"))):previous[key]===value);
    }
    const [existing]=await db(lookup);
    if(existing&&!matching(existing))fail(409,"Notulen sudah ada. Buka formulir baru.");
    if(!existing)await storage.put(key,bytes);
    if(existing){
      const {file_data,object_key,...metadata}=existing;
      return metadata;
    }
    let saved;
    try {
      [saved]=await db("erp_operations_meetings?select="+meetingColumns,{method:"POST",representation:true,body:record});
    } catch(error) {
      if(error.status!==409)throw error;
      const [previous]=await db(lookup);
      if(!matching(previous))throw error;
      const {file_data,object_key,...metadata}=previous;
      saved=metadata;
    }
    if(!saved)fail(409,"Notulen belum tersimpan. Coba lagi.");
    return saved;
  }

  async function download(id) {
    if(typeof id!=="string"||!uuid.test(id))fail(404,"Notulen tidak ditemukan.");
    const url="erp_operations_meetings?id=eq."+id;
    const [visible]=await db(url+"&select=project_id");
    if(!visible)fail(404,"Notulen tidak ditemukan.");
    await authorize(visible.project_id);
    const [document]=await db(url+"&select=file_name,file_data,object_key");
    if(!document)fail(404,"Notulen tidak ditemukan.");
    if(document.object_key)return {url:storage.downloadUrl(document.object_key,document.file_name)};
    return {name:document.file_name,bytes:Buffer.from(document.file_data,"base64")};
  }
  return {checkIns,checkIn,meetings,addMeeting,download};
}
