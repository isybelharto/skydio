import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, ClipboardList, FileText } from "lucide-react";
import { getErpNavigation, requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { operationsReport } from "@/lib/erp/operations-report.mjs";
import { workService } from "@/lib/erp/work.mjs";
import OperationsCheckIns from "@/components/erp/OperationsCheckIns";
import ModuleHeader from "@/components/erp/ModuleHeader";
import { Button } from "@/components/ui/button";

export default async function Page({searchParams}) {
  const {project,jenis}=await searchParams??{};
  if(project!==undefined&&(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project)))notFound();
  await requirePage("/operations",project);
  const session=await requireSession();
  const runtime=erpRuntime();
  const [overview,log,navigation]=await Promise.allSettled([
    workService(runtime,session).read("operations",project),
    operationsReport(runtime,session).checkIns(project),
    getErpNavigation()
  ]);
  const canOpenTask=navigation.status==="fulfilled"&&navigation.value.some(item=>item.href==="/operations");
  const notes=overview.status==="fulfilled"?overview.value.items:null;
  const scope=project?"?project="+encodeURIComponent(project):"";
  const noteLink="/operations/notes"+scope+
    (["Keputusan","Risiko"].includes(jenis)?(scope?"&":"?")+"jenis="+encodeURIComponent(jenis):"");
  return <div className="erp-work">
    <ModuleHeader title="Dashboard Operasional" description="Pantau check-in, keputusan, dan risiko operasional."
      metrics={notes&&[
        ["Keputusan terbuka",notes.filter(row=>row.kind==="Keputusan"&&row.status!=="Selesai").length],
        ["Risiko terbuka",notes.filter(row=>row.kind==="Risiko"&&row.status!=="Selesai").length],
        ["Catatan selesai",notes.filter(row=>row.status==="Selesai").length]
      ]||[]}/>
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline"><Link href={noteLink}>Keputusan &amp; Risiko <ArrowUpRight aria-hidden="true"/></Link></Button>
      {canOpenTask&&<Button asChild variant="outline"><Link href="/operations/task"><ClipboardList aria-hidden="true"/>Task</Link></Button>}
      <Button asChild variant="outline"><Link href={"/operations/report"+scope}><FileText aria-hidden="true"/>Report</Link></Button>
    </div>
    {log.status==="fulfilled"?<OperationsCheckIns key={project??""} project={project} {...log.value}/>:
      <section role="alert">Riwayat check-in belum dapat dimuat. Muat ulang halaman.</section>}
  </div>;
}
