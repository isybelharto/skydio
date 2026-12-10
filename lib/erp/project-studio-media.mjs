import { randomUUID } from "node:crypto";
import { AuthServiceError } from "./auth/supabase.mjs";

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validProject=value=>typeof value==="string"&&/^[a-zA-Z0-9_-]{1,180}$/.test(value);
const validMediaKey=value=>typeof value==="string"&&/^asset-[0-9a-f-]{36}$/i.test(value);
const validMime=value=>typeof value==="string"&&value.length<=100&&/^[\w.+-]+\/[\w.+-]+$/.test(value);
const fail=(status,message)=>{throw new AuthServiceError(status,message);};

export function projectStudioMedia({auth,client,storage},session) {
  async function owner(project,edit=true) {
    if(!validProject(project))fail(400,"Proyek tidak valid.");
    await auth.authorize(session,"project",project,edit);
    const result=await client.request("/rest/v1/rpc/erp_project_studio",{
      method:"POST",token:session.token,body:{project_key:project,operation:"authorize-upload"}
    });
    if(!uuid.test(result?.owner??""))fail(403,"Cakupan proyek tidak tersedia.");
    return result.owner;
  }

  function validateUpload({size,type}={}) {
    if(!Number.isSafeInteger(size)||size<1||size>1_000_000_000)fail(400,"Ukuran file harus antara 1 byte dan 1 GB.");
    if(!validMime(type))fail(400,"Jenis file tidak valid.");
  }

  async function prepare(project,input) {
    validateUpload(input);
    const ownerId=await owner(project,true);
    const key="asset-"+randomUUID();
    const path="project-studio/"+ownerId+"/projects/"+project+"/"+key;
    const ticket=storage.prepareStudioUpload(path,input.size,input.type);
    return {key,url:ticket.url,headers:ticket.headers,type:input.type,scope:project,provider:"cloudeka"};
  }

  async function complete(project,input) {
    validateUpload(input);
    if(!validMediaKey(input.key))fail(400,"Media tidak valid.");
    const ownerId=await owner(project,true);
    const path="project-studio/"+ownerId+"/projects/"+project+"/"+input.key;
    await storage.verifyStudioUpload(path,input.size,input.type);
    return {key:input.key,type:input.type,scope:project,provider:"cloudeka"};
  }

  async function get(project,{key,type,name}={}) {
    if(!validProject(project)||!validMediaKey(key))fail(400,"Media tidak valid.");
    if(!validMime(type))fail(400,"Jenis media tidak valid untuk pratinjau.");
    await auth.authorize(session,"project",project,false);
    const authorized=await client.request("/rest/v1/rpc/erp_project_studio",{
      method:"POST",token:session.token,body:{project_key:project,operation:"authorize-preview",media_key:key}
    });
    if(!uuid.test(authorized?.owner??""))fail(403,"Akses media ditolak.");
    const snapshot=await client.request("/rest/v1/rpc/erp_project_studio",{
      method:"POST",token:session.token,body:{project_key:project,operation:"read"}
    });
    const assets=(snapshot?.rows?.Asset||[]).filter(row=>[row.Media,row.Sampul].some(file=>file?.key===key));
    const asset=assets.find(row=>row["Asset lock"]!=="Approved")||assets[0];
    const canDownload=snapshot?.canDownload!==false&&assets.every(row=>row["Asset lock"]==="Approved");
    const path="project-studio/"+authorized.owner+"/projects/"+project+"/"+key;
    const fileName=typeof name==="string"&&name.trim()?name.trim().slice(0,255):key;
    const previewTypes=["video/mp4","video/webm","video/quicktime","image/jpeg","image/png","image/webp",
      "audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/aac","audio/ogg","audio/mp4","audio/flac","audio/x-flac"];
    const downloadUrl=canDownload?storage.downloadUrl(path,fileName):null;
    const url=previewTypes.includes(type.toLowerCase())?storage.previewUrl(path,type):downloadUrl;
    return {url,downloadUrl,canDownload,assetLock:asset?.["Asset lock"]||"Menunggu persetujuan"};
  }

  return {prepare,complete,get};
}
