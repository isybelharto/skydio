import { assetTypes, schema, translate } from "../pm-production.js";
import { AuthServiceError } from "./auth/supabase.mjs";

export const studioTabs = ["Asset","Episode","Storyline","Video Generated","1 Minuted Final"];
export const studioFormats = ["Series · 16:9","Drama Vertikal · 9:16"];
export const storyStatuses = ["Pending","In Progress","Approved","Rejected"];
const extras = {
  Timeline: [["Fase",["Pre-Production","Production","Post-Production"]],["Urutan","number"]],
  Asset: [["Kode","text"],["Gender",["Male","Female"]],["Profile Character","textarea"],["Prompt Character","textarea"]],
  Storyline: [["Tag aset","text"],["Status video",storyStatuses],["Retry","number"],
    ["Catatan hasil","textarea"],["Transkrip","textarea"],["Video","file"]],
  "Video Generated": [["Catatan","textarea"],["Transkrip","textarea"]],
  "1 Minuted Final": [["Sampul","file"],["Catatan","textarea"],["Transkrip","textarea"]]
};
const mediaRequired = {"Video Generated":"Video","1 Minuted Final":"Ekspor"};
export const studioFields = kind => [...schema[kind].fields,...(extras[kind] || [])];
export const studioFormat = format => format === "series" ? studioFormats[0] : format === "vertical" ? studioFormats[1] : format;
const validId = value => typeof value==="string" && /^[a-zA-Z0-9_-]{1,180}$/.test(value);
export const validMediaKey = value => typeof value==="string" && /^asset-[0-9a-f-]{36}$/i.test(value);
const fail = (code,message) => { throw new AuthServiceError(code,message); };

function cleanRecord(project,kind,record) {
  if (!validId(record?.id)) fail(400,"ID catatan tidak valid.");
  const characterAsset=kind==="Asset"&&record?.Kategori==="Aset Visual Utama"&&record?.Subkategori==="Character Sheet";
  const voiceOverAsset=kind==="Asset"&&record?.Kategori==="Aset Audio"&&record?.Subkategori==="Voice Over & Dialogue";
  const standaloneVoiceRole=voiceOverAsset&&/^(?:VO|CAST)-/.test(record?.Kode||"");
  const profiledVisualAsset=kind==="Asset"&&record?.Kategori==="Aset Visual Utama"&&
    ["Wardrobe / Costume Sheet","Environment / Location Concept","Prop & Vehicle Sheet","Style Reference / Moodboard"].includes(record?.Subkategori);
  const fields=characterAsset
    ? [...studioFields(kind),["Profile Character","textarea"],["Prompt Character","textarea"],["Voice Over","@Asset[]"]]
    : profiledVisualAsset?[...studioFields(kind),["Profile Character","textarea"],["Prompt Character","textarea"]]
    : voiceOverAsset?[...studioFields(kind),["Nama Character","@Asset"]]:studioFields(kind);
  const clean={id:record.id};
  for(const [key,type] of fields) {
    if(!Object.hasOwn(record,key)) continue;
    if(kind==="Asset"&&key==="Versi")continue;
    if(key==="Gender"&&!characterAsset)continue;
    const value=record[key];
  const max={ "Tag aset":250,"Catatan hasil":3000,Prompt:10000,Scenario:20000 }[key] ?? (type==="textarea"?20000:180);
    if(type==="file") {
      if(value===null && (kind==="Storyline"||kind==="Asset")) { clean[key]=null; continue; }
      if(!validMediaKey(value?.key)||typeof value.name!=="string"||!value.name.trim()||value.name.length>255||
        (value.scope!==undefined&&value.scope!==project) ||
        (value.type!==undefined&&(typeof value.type!=="string"||value.type.length>100))) fail(400,"Media tidak valid.");
    } else if(typeof type==="string"&&type.endsWith("[]")) {
      const values=Array.isArray(value)?value:typeof value==="string"&&value?[value]:[];
      if((!Array.isArray(value)&&typeof value!=="string")||values.length>200||
        values.some(item=>typeof item!=="string"||!validId(item.trim()))) fail(400,"Pilihan aset tidak valid: "+key);
      clean[key]=[...new Set(values.map(item=>item.trim()))];
      continue;
    } else if(type==="number") {
      if(typeof value!=="number"||!Number.isFinite(value)||value<0||
        (key==="Retry"&&(!Number.isInteger(value)||value>99999))) fail(400,"Angka tidak valid: "+key);
    } else if(typeof value!=="string"||value.length>max||(Array.isArray(type)&&value&&!type.includes(value))) {
      fail(400,"Periksa isian "+key+".");
    }
    clean[key]=typeof value==="string" ? value.trim() : value;
  }
  if(!clean[fields[0][0]])fail(400,"Judul atau kode catatan wajib diisi.");
  if(kind==="Episode"&&!clean.Judul)fail(400,"Judul episode wajib diisi.");
  if(mediaRequired[kind]&&!clean[mediaRequired[kind]])fail(400,"Unggah media terlebih dahulu.");
  if(kind==="Asset" && (!Object.hasOwn(assetTypes,clean.Kategori)||!assetTypes[clean.Kategori].includes(clean.Subkategori)))fail(400,"Pilih jenis aset yang sesuai.");
  if(voiceOverAsset&&!standaloneVoiceRole&&!validId(clean["Nama Character"]))fail(400,"Pilih Nama Character dari arsip proyek.");
  if(kind==="Storyline" && (!validId(clean.Episode)||!validId(clean.PIC)))fail(400,"Pilih Episode dan PIC untuk plot ini.");
  if(kind==="Scene" && (!validId(clean.Episode)||!validId(clean.Plot)))fail(400,"Pilih Episode dan Plot untuk scene ini.");
  if(kind==="Episode" && clean.Format && !studioFormats.includes(clean.Format))fail(400,"Pilih format episode.");
  return translate(kind,clean,true);
}

export function projectStudioService({auth,client},session) {
  const request=(project,operation,fields={})=>client.request("/rest/v1/rpc/erp_project_studio",{
    method:"POST",token:session.token,body:{project_key:project,operation,...fields}
  });
  async function permit(project,edit) {
    if(!validId(project))fail(400,"Proyek tidak valid.");
    await auth.authorize(session,"project",project,edit);
  }
  async function read(project) {
    await permit(project,false);
    const data=await request(project,"read");
    if(!data?.rows)fail(404,"Ruang Studio tidak ditemukan.");
    return {...data,project:{...data.project,format:studioFormat(data.project.format)},rows:Object.fromEntries(
      Object.entries(data.rows).map(([kind,rows])=>[kind,rows.map(row=>translate(kind,row))])
    )};
  }
  async function write(project,{kind,operation,record,revision}={}) {
    if(operation==="comment"){
      await permit(project,false);
      if(kind!=="Asset"||!validId(record?.id)||typeof record?.comment!=="string"||!record.comment.trim()||record.comment.trim().length>4000||Object.keys(record).some(key=>!["id","comment"].includes(key))||!Number.isSafeInteger(revision)||revision<0||revision>2147483647)fail(400,"Komentar aset tidak valid.");
      return request(project,"comment",{record_kind:"Asset",entry:{id:record.id,comment:record.comment.trim()},expected_revision:revision});
    }
    if(operation==="review"){
      await permit(project,false);
      if(kind!=="Asset"||!validId(record?.id)||!["Approved","Ditolak"].includes(record?.["Asset lock"])||Object.keys(record).some(key=>!["id","Asset lock"].includes(key))||!Number.isSafeInteger(revision)||revision<0)fail(400,"Approval hanya boleh mengubah status aset.");
      return request(project,"review",{record_kind:"Asset",entry:{id:record.id,"Asset lock":record["Asset lock"]},expected_revision:revision});
    }
    await permit(project,true);
    if(!["save","delete"].includes(operation)||![...studioTabs,"Scene","Timeline"].includes(kind)||
      !validId(record?.id)||!Number.isSafeInteger(revision)||revision<0||revision>2147483647) fail(400,"Catatan Studio tidak valid.");
    return request(project,operation,{
      record_kind:kind,entry:operation==="save"?cleanRecord(project,kind,record):{id:record.id},expected_revision:revision
    });
  }
  async function media(project,mode,key,options={}) {
    if(!["get","put","prepare","complete"].includes(mode))fail(400,"Operasi media tidak valid.");
    await permit(project,mode!=="get");
    if((mode==="get"||mode==="complete")&&!validMediaKey(key))fail(400,"Media tidak valid.");
    const query=new URLSearchParams({"studio-project":project,"studio-mode":mode});
    if(key)query.set("key",key);
    return client.request("/functions/v1/asset-storage?"+query,{
      ...options,method:"POST",token:session.token,localTeamOrigin:true
    });
  }
  async function brick(project){await permit(project,false);return request(project,"brick");}
  return {read,write,media,brick};
}
