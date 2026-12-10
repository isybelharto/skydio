import { notFound, redirect } from "next/navigation";
import { getErpNavigation, requireSession, requirePage } from "@/lib/erp/auth/page-guard";
import WorkPanel from "@/components/erp/WorkPanel";

export default async function ProjectPage({searchParams}) {
  const session=await requireSession();
  if(session.user.accountType==="website_admin")notFound();
  const params=await searchParams;
  const project=params?.project;
  if(project!==undefined)await requirePage("/project",project);
  if (project === undefined && session.user.member) {
    const modules = await getErpNavigation();
    if (!modules.some(module => module.id === "project")) redirect(modules[0]?.href || "/profile");
  }
  const tab = params?.tab;
  const tabs = {overview:"Dashboard",dashboard:"Dashboard",asset:"Asset",episode:"Episode",storyline:"Storyline",generated:"Video Generated",final:"1 Minuted Final",team:"Tim & Akses",scene:"Scene",keyframe:"Keyframe",progress:"Progress & QC",timeline:"Timeline",handover:"Serah terima",documents:"Dokumen",tasks:"Tugas tim",mytasks:"Tugas saya"};
  const initialTab = typeof tab === "string" && Object.hasOwn(tabs,tab) ? tabs[tab] : undefined;
  return <WorkPanel key={(project || "list") + ":" + (initialTab || "")} area="project" project={project}
    initialTab={initialTab} assetGroup={params?.["asset-group"]}/>;
}
