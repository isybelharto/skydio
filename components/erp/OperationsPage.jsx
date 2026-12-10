import { notFound } from "next/navigation";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { workService } from "@/lib/erp/work.mjs";
import OperationsBoard from "@/components/erp/OperationsBoard";

export default async function OperationsPage({ searchParams, tasks = false }) {
  const { project: requestedProject, jenis } = await searchParams ?? {};
  const project = tasks ? undefined : requestedProject;
  if(project!==undefined&&(typeof project!=="string"||!/^[\w-]{1,180}$/.test(project)))notFound();
  await requirePage(tasks?"/operations/task":"/operations",project);
  try {
    const data=await workService(erpRuntime(),await requireSession()).read(tasks?"operation-tasks":"operations",project);
    return <OperationsBoard key={(project??"")+":"+(jenis??"")} {...data} project={project} initialKind={jenis} tasks={tasks}/>;
  } catch(error) {
    if(error.status===403)notFound();
    return <div className="erp-work"><h1>{tasks?"Task":"Operasional"}</h1><section role="alert">Papan belum dapat dimuat. Muat ulang halaman.</section></div>;
  }
}

