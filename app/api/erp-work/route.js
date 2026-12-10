import { cookies } from "next/headers";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { workService } from "@/lib/erp/work.mjs";

async function handle(request) {
  const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  try {
    const runtime=erpRuntime();
    if(request.method==="POST")runtime.origins.assertMutationRequest(request);
    const session=await runtime.auth.authenticate(runtime.cookies.read(await cookies()));
    const work=workService(runtime,session);
    if(request.method==="POST"){
      let body;
      try{body=await request.json()}catch{return reply({error:"JSON tidak valid."},400)}
      return reply(await work.write(body));
    }
    const params=new URL(request.url).searchParams;
    return reply(await work.read(params.get("area"),params.get("project")));
  } catch(e) {
    return reply({error:e.status?e.message:"Layanan kerja ERP belum tersedia."},e.status||503);
  }
}
export {handle as GET,handle as POST};
