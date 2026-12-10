import { AuthServiceError } from "./auth/supabase.mjs";
import { skydioIpOptions } from "./skydio-ip.mjs";
import { maxErpUploadBytes } from "./cloudeka-upload.mjs";
import { erpFileStorage } from "./cloudeka-storage.mjs";

const directoryColumns="id,kind,project_id,name,company,role,email,phone,status,address,notes";
const contentColumns="id,kind,project_id,title,description,file_name,mime_type,file_size,created_at,ip_name";
const mime={
  ip:{pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",txt:"text/plain",
    jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"},
  video:{mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"}
};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=(status,message)=>{throw new AuthServiceError(status,message);};
const legacyStoragePath="/storage/v1/object/authenticated/erp-marketing-content/";
const contents="erp_marketing_content";
const directory="erp_marketing_directory";

function scopeOf(project) {
  if(project!=null&&(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project)))fail(400,"Proyek tidak valid.");
  return project||"";
}
function field(body,key,max,required=false) {
  const value=typeof body[key]==="string"?body[key].trim():"";
  if(value.length>max||required&&!value)fail(400,"Periksa isian formulir.");
  return value;
}

export function marketingWorkspace({client,auth,storage=erpFileStorage()},session) {
  const request=(path,opts)=>client.request(path,{...opts,token:session.token});
  const db=(path,opts)=>request("/rest/v1/"+path,opts);
  const authorize=(scope,edit=false)=>auth.authorize(session,"marketing",scope||null,edit);
  const own="&created_by=eq."+session.user.id;

  async function list(kind,project) {
    const scope=scopeOf(project);
    await authorize(scope);
    const path=kind==="content"?contents+"?select="+contentColumns+"&ready=eq.true&order=created_at.desc,id.desc":
      directory+"?select="+directoryColumns+"&kind=eq."+kind+"&order=name,id";
    const [rows,canWrite]=await Promise.all([
      db(path+(scope?"&project_id=eq."+scope:"")+"&limit=200"),
      authorize(scope,true).then(()=>true).catch(error=>{if(error.status===403)return false;throw error;})
    ]);
    return {rows,canWrite};
  }

  async function insert(url,record,filter="") {
    let saved;
    try {
      [saved]=await db(url,{method:"POST",representation:true,body:record});
    } catch(error) {
      if(error.status!==409)throw error;
      [saved]=await db(url+"&id=eq."+record.id+filter);
      if(!saved||!Object.entries(record).every(([key,value])=>saved[key]===value))throw error;
    }
    if(!saved)fail(409,"Data belum tersimpan. Coba lagi.");
    return saved;
  }

  async function saveDirectory(project,kind,body) {
    const scope=scopeOf(project);
    await authorize(scope,true);
    if(!["contact","customer"].includes(kind)||typeof body.id!=="string"||!uuid.test(body.id))fail(400,"Data direktori tidak valid.");
    const record={id:body.id,kind,project_id:scope,name:field(body,"name",180,true),company:field(body,"company",180),
      role:field(body,"role",100),email:field(body,"email",254),phone:field(body,"phone",50),
      address:field(body,"address",1000),notes:field(body,"notes",2000),status:body.status};
    if(!["Prospek","Aktif","Nonaktif"].includes(record.status)||
      record.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email))fail(400,"Periksa status dan alamat email.");
    return insert(directory+"?select="+directoryColumns,record);
  }

  async function reserve(project,body) {
    const scope=scopeOf(project);
    await authorize(scope,true);
    const ipName=body.ip_name??(body.kind==="video"?"Skydio":null);
    if(!skydioIpOptions.includes(ipName))fail(400,"Pilih IP Skydio yang tersedia.");
    const name=field(body,"file_name",180,true), extension=name.split(".").at(-1).toLowerCase();
    const formats=Object.hasOwn(mime,body.kind)?mime[body.kind]:{};
    const mimeType=name.includes(".")&&Object.hasOwn(formats,extension)?formats[extension]:null;
    if(typeof body.id!=="string"||!uuid.test(body.id)||!mimeType||/[\x00-\x1f\x7f/\\]/.test(name)||
      !Number.isSafeInteger(body.file_size)||body.file_size<1||body.file_size>maxErpUploadBytes)
      fail(400,"Pilih file yang sesuai dengan jenis konten dan berukuran maksimal 1 GB.");
    return insert(contents+"?select="+contentColumns+",ready,object_key",{id:body.id,project_id:scope,kind:body.kind,ip_name:ipName,
      title:field(body,"title",180,true),description:field(body,"description",2000),
      file_name:name,mime_type:mimeType,file_size:body.file_size,object_key:"erp/marketing/"+body.id},own);
  }

  async function editableUpload(id) {
    if(typeof id!=="string"||!uuid.test(id))fail(404,"Konten tidak ditemukan.");
    const path=contents+"?id=eq."+id+own;
    const [row]=await db(path+"&select="+contentColumns+",ready,object_key");
    if(!row)fail(404,"Konten tidak ditemukan.");
    await authorize(row.project_id,true);
    return {row,path};
  }

  async function startUpload(id) {
    const {row}=await editableUpload(id);
    if(row.ready)return {completed:row};
    if(!row.object_key)fail(409,"Buka formulir unggah baru untuk file ini.");
    return storage.prepareUpload(row.object_key,row.file_size,row.mime_type);
  }

  async function finishUpload(id) {
    const {row,path}=await editableUpload(id);
    if(row.ready)return row;
    if(!row.object_key)fail(409,"Buka formulir unggah baru untuk file ini.");
    const published=await storage.publishUpload(row.object_key,row.file_size,row.mime_type);
    return markReady(path,row.object_key,published);
  }

  async function markReady(path,key,published) {
    const [saved]=await db(path+"&ready=eq.false&select="+contentColumns+",ready",{method:"PATCH",representation:true,
      body:{ready:true,published_key:published}});
    if(saved){
      await storage.discardUpload(key).catch(()=>{});
      return saved;
    }
    const [completed]=await db(path+"&ready=eq.true&select="+contentColumns+",ready,published_key");
    if(!completed)fail(409,"Ulangi simpan untuk menyelesaikan unggahan.");
    if(completed.published_key!==published)await storage.discard(published).catch(()=>{});
    return completed;
  }

  async function download(id,{preview=false}={}) {
    if(typeof id!=="string"||!uuid.test(id))fail(404,"Konten tidak ditemukan.");
    const [entry]=await db(contents+"?id=eq."+id+"&ready=eq.true&select=project_id,file_name,mime_type,object_key,published_key");
    if(!entry)fail(404,"Konten tidak ditemukan.");
    await authorize(entry.project_id);
    if(preview&&!["video/mp4","video/webm","video/quicktime","image/jpeg","image/png","image/webp"].includes(entry.mime_type))fail(415,"Pratinjau belum tersedia untuk jenis file ini.");
    if(entry.object_key)return {url:preview?storage.previewUrl(entry.published_key||entry.object_key,entry.mime_type):storage.downloadUrl(entry.published_key||entry.object_key,entry.file_name),type:entry.mime_type};
    return {name:entry.file_name,type:entry.mime_type,response:await request(legacyStoragePath+id,{rawResponse:true})};
  }
  return {list,saveDirectory,reserve,startUpload,finishUpload,download};
}
