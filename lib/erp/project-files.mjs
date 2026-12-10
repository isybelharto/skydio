import { erpFileStorage } from "./cloudeka-storage.mjs";
import { maxErpUploadBytes } from "./cloudeka-upload.mjs";
import { AuthServiceError } from "./auth/supabase.mjs";

const idFormat = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const listColumns = "id,title,file_name,file_size,uploader_name,uploaded_at,created_at,revision,deleting,can_edit,can_delete";
const fileColumns = "id,owner_id,project_id,uploader_id,title,file_name,file_size,published_key,revision,ready,deleting";
const type = "application/octet-stream";
const keyOf = row => "erp/project/" + row.owner_id + "/" + row.project_id + "/" + row.id;
const fail = (status, message) => { throw new AuthServiceError(status, message); };
const stale = () => fail(409,"Dokumen sudah berubah. Buka kembali untuk melihat versi terbaru.");

function readTitle(value) {
  const title=typeof value==="string" ? value.trim() : "";
  if(!title || title.length>180 || /[\x00-\x1f\x7f]/.test(title))
    fail(400,"Isi judul dokumen dengan 1–180 karakter.");
  return title;
}

function readFile(name,size) {
  const filename=typeof name==="string" ? name.trim() : "";
  if(!filename || filename.length>180 || /[\x00-\x1f\x7f/\\]/.test(filename) ||
    !Number.isSafeInteger(size) || size<1 || size>maxErpUploadBytes)
    fail(400,"Periksa nama file dan ukuran maksimal 1 GB.");
  return {file_name:filename,file_size:size};
}

function checkId(id) {
  if(typeof id!=="string" || !idFormat.test(id))fail(404,"Dokumen tidak ditemukan.");
}

export function projectFiles({client,auth,storage=erpFileStorage()},session,studio) {
  const db = (path, options) => client.request("/rest/v1/" + path, { ...options, token: session.token });

  async function permit(project, edit) {
    if(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project))fail(400,"Proyek tidak valid.");
    if(!edit)return studio.read(project);
    await auth.authorize(session,"project",project,true);
    const {owner}=await db("rpc/erp_project_studio",{method:"POST",body:{project_key:project,operation:"authorize-upload"}})??{};
    if(!idFormat.test(owner))fail(403,"Cakupan proyek tidak tersedia.");
    return owner;
  }

  const collection = project => "erp_project_files?project_id=eq." + project;
  const byId = (project,id) => collection(project) + "&id=eq." + id;
  const own = "&uploader_id=eq." + session.user.id;

  async function list(project) {
    const {canEdit,canDownload}=await permit(project,false);
    const rows=await db("erp_project_file_listing?project_id=eq."+project+"&select="+listColumns+"&order=uploaded_at.desc,id.desc&limit=200");
    return {rows:rows.map(row=>({...row,can_edit:canEdit&&row.can_edit,can_delete:canEdit&&row.can_delete})),canEdit,canDownload:canDownload!==false};
  }

  async function start(project, {id,name,size,title}) {
    const owner=await permit(project,true);
    checkId(id);
    if(title===undefined)fail(400,"Muat ulang halaman Dokumen lalu isi judul sebelum mengunggah file.");
    const row={id,project_id:project,owner_id:owner,title:readTitle(title),...readFile(name,size)};
    let saved;
    try {
      [saved]=await db("erp_project_files?select=id,ready",{method:"POST",representation:true,body:row});
    } catch(error) {
      if(error.status!==409)throw error;
      const [previous]=await db(byId(project,id)+own+"&owner_id=eq."+owner+"&deleting=eq.false&select="+fileColumns);
      if(!previous || previous.title!==row.title || previous.file_name!==row.file_name || previous.file_size!==size)throw error;
      saved=previous;
    }
    if(!saved)fail(409,"Dokumen belum tersedia. Coba lagi.");
    return saved.ready?{completed:true}:storage.prepareUpload(keyOf(row),size,type);
  }

  async function finish(project,id) {
    const owner=await permit(project,true);
    checkId(id);
    const path=byId(project,id)+own+"&owner_id=eq."+owner+"&deleting=eq.false";
    const [row]=await db(path+"&select=file_size,ready");
    if(!row)fail(404,"Dokumen tidak ditemukan.");
    if(row.ready)return {ok:true};
    const key=keyOf({id,owner_id:owner,project_id:project});
    const published=await storage.publishUpload(key,row.file_size,type);
    const saved=await db(path+"&ready=eq.false&select=id",{method:"PATCH",representation:true,
      body:{ready:true,published_key:published}});
    if(saved?.length)await storage.discardUpload(key).catch(()=>{});
    else {
      const [completed]=await db(path+"&ready=eq.true&select=published_key");
      if(!completed)fail(409,"Dokumen belum dapat disimpan. Coba lagi.");
      if(completed.published_key!==published)await storage.discard(published).catch(()=>{});
    }
    return {ok:true};
  }

  async function edit(project,id,body,mode) {
    const owner=await permit(project,true);
    checkId(id);
    const {revision,changeId}=body;
    if(!idFormat.test(revision)||!idFormat.test(changeId)||revision===changeId)
      fail(400,"Versi perubahan dokumen tidak valid.");
    const title=readTitle(body.title);
    const replacement=mode!=="edit";
    const file=replacement ? readFile(body.name,body.size) : {};
    const path=byId(project,id)+"&owner_id=eq."+owner+own+"&ready=eq.true&deleting=eq.false";
    const readCurrent=async ()=>(await db(path+"&select="+fileColumns))[0];
    const row=await readCurrent();
    if(!row)fail(403,"Hanya pengunggah yang dapat mengedit dokumen ini.");
    const alreadyApplied=current=>current?.revision===changeId && current.title===title &&
      (!replacement || (current.file_name===file.file_name && current.file_size===file.file_size));
    if(alreadyApplied(row))return {ok:true,completed:true};
    if(row.revision!==revision)stale();

    // Each edit attempt gets its own staging object, even across browser tabs.
    const uploadKey="erp/project-replacement/"+owner+"/"+project+"/"+id+"-"+changeId;
    if(mode==="replace-start")return storage.prepareUpload(uploadKey,file.file_size,type);
    const published=replacement ? await storage.publishUpload(keyOf(row),file.file_size,type,uploadKey) : null;
    const values={title,revision:changeId,...file,...(replacement && {published_key:published})};
    let current;
    let failure;
    try {
      [current]=await db(path+"&revision=eq."+revision+"&select="+fileColumns,
        {method:"PATCH",representation:true,body:values});
    } catch(error) {
      failure=error;
    }
    // A timeout can arrive after the transaction committed. Read the winner
    // before discarding any immutable object or reporting a conflict.
    if(!current)current=await readCurrent();
    if(current && published && current.published_key!==published && (!failure || failure.status<500 || current.revision!==revision))
      await storage.discard(published).catch(()=>{});
    if(!alreadyApplied(current)){
      if(failure)throw failure;
      stale();
    }
    if(replacement){
      await storage.discardUpload(uploadKey).catch(()=>{});
      await storage.discard(row.published_key||keyOf(row)).catch(()=>{});
    }
    return {ok:true};
  }

  async function remove(project,id,revision) {
    const owner=await permit(project,true);
    checkId(id);
    if(!idFormat.test(revision))fail(400,"Versi dokumen tidak valid.");
    const manager=await db("rpc/erp_project_manager_allowed",
      {method:"POST",body:{owner,project_key:project,for_edit:true}});
    if(manager!==true)fail(403,"Hanya Project Manager proyek ini yang dapat menghapus dokumen.");

    const path=byId(project,id)+"&owner_id=eq."+owner+"&ready=eq.true";
    const lookup=path+"&select="+fileColumns;
    let [row]=await db(lookup);
    if(!row)return {ok:true};
    if(row.revision!==revision)stale();
    const versioned=path+"&revision=eq."+revision;
    if(!row.deleting){
      [row]=await db(versioned+"&deleting=eq.false&select="+fileColumns,
        {method:"PATCH",representation:true,body:{deleting:true}});
      if(!row){
        [row]=await db(lookup);
        if(!row)return {ok:true};
        if(!row.deleting || row.revision!==revision)stale();
      }
    }
    // Pending removal blocks edits and new download links. A manager can retry
    // the same operation if storage or the final database request is unavailable.
    try {await storage.discard(row.published_key||keyOf(row));}
    catch {fail(503,"File belum terhapus dari penyimpanan. Coba hapus lagi.");}
    const removed=await db(versioned+"&deleting=eq.true&select=id",{method:"DELETE",representation:true});
    if(!removed?.length && (await db(lookup)).length)
      fail(409,"Penghapusan belum selesai. Coba hapus lagi.");
    return {ok:true};
  }

  async function download(project,id) {
    const snapshot=await permit(project,false);
    if(snapshot.canDownload===false)fail(403,"Peran ini tidak memiliki izin unduh dokumen.");
    checkId(id);
    const [row]=await db(byId(project,id)+"&ready=eq.true&deleting=eq.false&select=owner_id,project_id,id,file_name,published_key");
    if(!row)fail(404,"Dokumen tidak ditemukan.");
    return storage.downloadUrl(row.published_key||keyOf(row),row.file_name);
  }
  async function preview(project,id){
    await permit(project,false);checkId(id);
    const [row]=await db(byId(project,id)+"&ready=eq.true&deleting=eq.false&select=owner_id,project_id,id,file_name,published_key");
    if(!row)fail(404,"Dokumen tidak ditemukan.");
    const ext=String(row.file_name||"").split(".").pop().toLowerCase();
    const mime={pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp"}[ext];
    if(!mime)fail(415,"Pratinjau belum tersedia untuk format dokumen ini.");
    return storage.previewUrl(row.published_key||keyOf(row),mime);
  }
  return {list,start,finish,edit,remove,download,preview};
}
