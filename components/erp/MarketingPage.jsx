import { notFound } from "next/navigation";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { marketingWorkspace } from "@/lib/erp/marketing-workspace.mjs";
import MarketingRecords from "./MarketingRecords";
import ModuleHeader from "./ModuleHeader";

const pages={contact:["Contact","Kelola kontak dan penanggung jawab perusahaan."],
  customer:["Customer","Kelola data pelanggan dan informasi kontaknya."],
  content:["Content","Arsipkan aset IP dan video yang disiapkan untuk media sosial."]};

export default async function MarketingPage({kind,searchParams}) {
  const {project}=await searchParams??{};
  if(project!==undefined&&(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project)))notFound();
  await requirePage("/marketing/"+kind,project);
  let data;
  try {
    data=await marketingWorkspace(erpRuntime(),await requireSession()).list(kind,project);
  } catch(error) {
    if(error.status===403)notFound();
  }
  const [title,description]=pages[kind];
  return <div className="erp-work"><ModuleHeader title={title} description={description}/>
    {data?<MarketingRecords key={kind+(project??"")} {...data} kind={kind} title={title} project={project}/>:
      <section role="alert">Daftar belum dapat dimuat. Muat ulang halaman.</section>}
  </div>;
}
