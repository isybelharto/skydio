import { cookies } from "next/headers";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { marketingWorkspace } from "@/lib/erp/marketing-workspace.mjs";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(body,status=200)=>Response.json(body,{headers,status});

async function handle(request) {
  try {
    const runtime=erpRuntime();
    const params=new URL(request.url).searchParams;
    if(request.method==="POST")runtime.origins.assertMutationRequest(request);
    const session=await runtime.auth.authenticate(runtime.cookies.read(await cookies()));
    const marketing=marketingWorkspace(runtime,session);
    if(request.method==="GET"){
      const preview=params.get("preview")==="1";
      const {name,response,url,type}=await marketing.download(params.get("file"),{preview});
      if(url)return new Response(null,{headers:{...headers,Location:url,"Referrer-Policy":"no-referrer"},status:303});
      const filename=encodeURIComponent(name).replace(/['()*]/g,value=>"%"+value.charCodeAt(0).toString(16));
      return new Response(response.body,{headers:{...headers,"Content-Type":preview?type:"application/octet-stream",
        "Content-Disposition":(preview?"inline":"attachment")+"; filename*=UTF-8''"+filename}});
    }
    if(params.has("startUpload"))return reply(await marketing.startUpload(params.get("startUpload")));
    if(params.has("finishUpload"))return reply(await marketing.finishUpload(params.get("finishUpload")));
    let body;
    try {body=await request.json();} catch {return reply({error:"Formulir tidak valid."},400);}
    if(!body||typeof body!=="object")return reply({error:"Formulir tidak valid."},400);
    const kind=params.get("kind"),project=params.get("project");
    return reply(await (kind==="content"?marketing.reserve(project,body):marketing.saveDirectory(project,kind,body)),201);
  } catch(error) {
    return reply({error:error.status?error.message:"Layanan Marketing belum tersedia."},error.status||503);
  }
}
export {handle as GET,handle as POST};
