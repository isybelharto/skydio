import { notFound } from "next/navigation";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { operationsReport } from "@/lib/erp/operations-report.mjs";
import ModuleHeader from "@/components/erp/ModuleHeader";
import OperationsMeetings from "@/components/erp/OperationsMeetings";

export default async function Page({searchParams}) {
  const {project}=await searchParams??{};
  if(project!==undefined&&(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project)))notFound();
  await requirePage("/operations/report",project);
  let data;
  try {
    data=await operationsReport(erpRuntime(),await requireSession()).meetings(project);
  } catch(error) {
    if(error.status===403)notFound();
  }
  return <div className="erp-work">
    <ModuleHeader title="Report" description="Arsip notulen rapat internal dan eksternal."/>
    {data?<OperationsMeetings key={project??""} project={project} {...data}/>:
      <section role="alert">Daftar notulen belum dapat dimuat. Muat ulang halaman.</section>}
  </div>;
}
