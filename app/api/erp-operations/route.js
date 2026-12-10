import { cookies } from "next/headers";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { AuthServiceError } from "@/lib/erp/auth/supabase.mjs";
import { meetingMaxBytes, operationsReport } from "@/lib/erp/operations-report.mjs";

const privateHeaders = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply = (body,status=200) => Response.json(body,{status,headers:privateHeaders});

async function meetingForm(request) {
  if(!/^multipart\/form-data\s*;/i.test(request.headers.get("content-type")||""))
    throw new AuthServiceError(415,"Gunakan formulir unggahan notulen.");
  const maxBody=meetingMaxBytes+32*1024;
  const reader=request.body?.getReader();
  if(!reader)throw new AuthServiceError(400,"File notulen diperlukan.");
  const chunks=[];
  let size=0;
  for (;;) {
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>maxBody){
      void reader.cancel().catch(()=>{});
      throw new AuthServiceError(413,"Ukuran file maksimal 3 MB.");
    }
    chunks.push(value);
  }
  try {
    return await new Response(new Blob(chunks),{headers:{"Content-Type":request.headers.get("content-type")}}).formData();
  } catch {
    throw new AuthServiceError(400,"Formulir notulen tidak valid.");
  }
}

async function handle(request) {
  try {
    const runtime=erpRuntime();
    const params=new URL(request.url).searchParams;
    const upload=request.method==="POST"&&params.get("action")==="meeting";
    if(request.method==="POST")runtime.origins.assertMutationRequest(request,{upload});
    const session=await runtime.auth.authenticate(runtime.cookies.read(await cookies()));
    const report=operationsReport(runtime,session);
    const project=params.get("project");
    if(request.method==="GET"){
      const {name,bytes,url}=await report.download(params.get("file"));
      if(url)return new Response(null,{headers:{...privateHeaders,Location:url,"Referrer-Policy":"no-referrer"},status:303});
      const filename=encodeURIComponent(name).replace(/['()*]/g,value=>"%"+value.charCodeAt(0).toString(16));
      return new Response(bytes,{headers:{...privateHeaders,"Content-Type":"application/octet-stream",
        "Content-Disposition":"attachment; filename*=UTF-8''"+filename}});
    }
    if(upload)return reply(await report.addMeeting(project,await meetingForm(request)),201);
    if(params.get("action")==="check-in")return reply(await report.checkIn(project));
    return reply({error:"Permintaan tidak valid."},400);
  } catch(error) {
    return reply({error:error.status?error.message:"Layanan Operations belum tersedia."},error.status||503);
  }
}

export {handle as GET,handle as POST};
