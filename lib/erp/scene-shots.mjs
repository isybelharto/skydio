import {AuthServiceError} from "./auth/supabase.mjs";
const fail=message=>{throw new AuthServiceError(400,message);};
const id=value=>typeof value==="string"&&/^[\w-]{1,180}$/.test(value);
const text=(value,max=20000)=>{
  if(typeof value!=="string"||value.length>max)fail("Isian shot tidak valid.");
  return value.trim();
};
export function cleanShots(input,project){
  if(!input||!Array.isArray(input.shots)||input.shots.length>120)fail("Maksimal 120 shot per Scene.");
  const ids=new Set(),codes=new Set();
  const shots=input.shots.map(row=>{
    if(!id(row.id)||ids.has(row.id))fail("ID shot tidak valid.");
    ids.add(row.id);
    const code=text(row.code,20);
    if(!/^SH\d{3,6}$/.test(code)||codes.has(code))fail("Kode SH harus unik dalam Scene.");
    codes.add(code);
    if(!Array.isArray(row.assets)||row.assets.length>200||row.assets.some(value=>!id(value)))fail("Pilihan aset shot tidak valid.");
    if(!Array.isArray(row.assetCodes)||row.assetCodes.length>200)fail("Kode aset shot tidak valid.");
    let clip=null;
    if(row.clip){
      const file=row.clip;
      if(!/^asset-[0-9a-f-]{36}$/i.test(file.key)||file.scope!==project||
        typeof file.type!=="string"||!file.type.startsWith("video/"))fail("Clip harus berasal dari proyek yang sama.");
      clip={key:file.key,scope:project,type:text(file.type,100),name:text(file.name,255),provider:"cloudeka"};
    }
    return {id:row.id,code,timecode:text(row.timecode,80),framing:text(row.framing,180),
      scenario:text(row.scenario),prompt:text(row.prompt),dialogue:text(row.dialogue),
      assets:[...new Set(row.assets)],assetCodes:[...new Set(row.assetCodes.map(value=>text(value,180)))],clip};
  });
  return {masterPrompt:text(input.masterPrompt),audio:text(input.audio),shots};
}
export function sceneShotsService({auth,client,storage},session){
  const call=(project,scene,operation,extra={})=>client.request("/rest/v1/rpc/erp_project_scene_shots",{
    method:"POST",token:session.token,body:{project_key:project,scene_key:scene,operation,...extra}});
  async function permit(project,scene,edit=false){
    if(!id(project)||!id(scene))fail("Scene tidak valid.");
    await auth.authorize(session,"project",project,edit);
  }
  return {
    async read(project,scene){await permit(project,scene);return call(project,scene,"read");},
    async save(project,scene,body){
      await permit(project,scene,true);
      if(!Number.isSafeInteger(body?.revision)||body.revision<0)fail("Versi shot tidak valid.");
      return call(project,scene,"save",{payload:cleanShots(body.payload,project),expected_revision:body.revision});
    },
    async media(project,scene,key){
      await permit(project,scene);
      const snapshot=await client.request("/rest/v1/rpc/erp_project_studio",{method:"POST",token:session.token,body:{project_key:project,operation:"read"}});
      const row=await call(project,scene,"read");
      const clip=row?.payload?.shots?.find(shot=>shot.clip?.key===key)?.clip;
      if(!clip||!row.owner)throw new AuthServiceError(404,"Clip shot tidak ditemukan.");
      const path="project-studio/"+row.owner+"/projects/"+project+"/"+clip.key;
      return {url:storage.previewUrl(path,clip.type),canDownload:snapshot.canDownload!==false,downloadUrl:snapshot.canDownload===false?null:storage.downloadUrl(path,clip.name)};
    }
  };
}
