import { cookies } from "next/headers";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { projectStudioService } from "@/lib/erp/studio-workspace.mjs";
import { projectFiles } from "@/lib/erp/project-files.mjs";
import { erpFileStorage } from "@/lib/erp/cloudeka-storage.mjs";
import { projectStudioMedia } from "@/lib/erp/project-studio-media.mjs";
import { sceneShotsService } from "@/lib/erp/scene-shots.mjs";
import { readProductionStats } from "@/lib/erp/project-dashboard.mjs";
import { dialoguesService } from "@/lib/erp/dialogues.mjs";

export const runtime = "nodejs";

async function handle(request) {
  const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  try {
    const runtime=erpRuntime();
    const params=new URL(request.url).searchParams;
    if(request.method==="POST")runtime.origins.assertMutationRequest(request,{upload:params.has("upload")});
    const session=await runtime.auth.authenticate(runtime.cookies.read(await cookies()));
    const studio=projectStudioService(runtime,session);
    const mediaFiles=projectStudioMedia({auth:runtime.auth,client:runtime.client,storage:erpFileStorage()},session);
    const project=params.get("project");
    if(params.has("dialogues")){
      const dialogues=dialoguesService({...runtime,storage:erpFileStorage()},session);
      if(request.method==="GET")return reply(params.has("media")?await dialogues.media(project,params.get("media")):await dialogues.read(project,params.get("scene")));
      let body;try{body=await request.json();}catch{return reply({error:"Form dialog tidak valid."},400);}
      return reply(await dialogues.write(project,body));
    }
    if(request.method==="GET"&&params.has("brick"))return reply(await studio.brick(project));
    if(request.method==="GET"&&params.has("dashboard"))return reply(await readProductionStats(runtime,session,studio,project));
    if(params.has("shots")){
      const shots=sceneShotsService({auth:runtime.auth,client:runtime.client,storage:erpFileStorage()},session);
      const scene=params.get("scene");
      if(request.method==="GET")return reply(params.has("clip")
        ?await shots.media(project,scene,params.get("clip")):await shots.read(project,scene));
      let body;
      try{body=await request.json();}catch{return reply({error:"Form shot tidak valid."},400);}
      return reply(await shots.save(project,scene,body));
    }
    if(params.has("documents")){
      const files=projectFiles(runtime,session,studio);
      const action=params.get("documents");
      const id=params.get("id");
      if(request.method==="GET"){
        if(action==="list")return reply(await files.list(project));
        if(!["download","preview"].includes(action))return reply({error:"Permintaan dokumen tidak valid."},400);
        const url=await files[action](project,id);
        return new Response(null,{status:303,headers:{Location:url,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
      }
      if(action==="finish")return reply(await files.finish(project,id));
      let body;
      try {body=await request.json();} catch {return reply({error:"Formulir tidak valid."},400);}
      if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Formulir tidak valid."},400);
      if(action==="start")return reply(await files.start(project,body));
      if(action==="delete")return reply(await files.remove(project,id,body.revision));
      if(["edit","replace-start","replace-finish"].includes(action))return reply(await files.edit(project,id,body,action));
      return reply({error:"Permintaan tidak valid."},400);
    }
    if(request.method==="GET") {
      return reply(params.has("media")
        ? await mediaFiles.get(project,{key:params.get("media"),type:params.get("type"),name:params.get("name")})
        : await studio.read(project));
    }
    if(params.has("upload")) {
      const uploadMode=params.get("upload");
      if(uploadMode==="prepare"||uploadMode==="complete") {
        let body;
        try {body=await request.json();} catch {return reply({error:"Data unggahan tidak valid."},400);}
        if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Data unggahan tidak valid."},400);
        const mode=uploadMode==="prepare"?"prepare":"complete";
        return reply(await mediaFiles[mode](project,body));
      }
      if(!request.body)return reply({error:"Pilih berkas untuk diunggah."},400);
      return reply(await studio.media(project,"put",null,{
        stream:request.body,contentType:request.headers.get("content-type"),
        contentLength:request.headers.get("content-length")
      }));
    }
    let body;
    try { body=await request.json(); } catch { return reply({error:"JSON tidak valid."},400); }
    return reply(await studio.write(project,body));
  } catch(error) {
    return reply({error:error.status?error.message:"Ruang Studio belum tersedia."},error.status||503);
  }
}
export {handle as GET,handle as POST};
