import { getErpNavigation, requirePage, requireSession } from '@/lib/erp/auth/page-guard';
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { workService } from "@/lib/erp/work.mjs";
import DashboardOverview from "@/components/erp/DashboardOverview";

export const metadata = {
  title: "Dashboard | SKYDIO ERP",
};

export default async function Page() {
  await requirePage("/dashboard");
  const session=await requireSession();
  const runtime=erpRuntime();
  const [navigation,notes,write]=await Promise.allSettled([
    getErpNavigation(),workService(runtime,session).read("dashboard-notes"),
    runtime.auth.authorize(session,"dashboard",null,true)
  ]);
  return <DashboardOverview links={navigation.status==="fulfilled"?navigation.value:[]}
    superuser={session.user.accountType==="super_admin"} notes={notes.status==="fulfilled"?notes.value:null}
    canWrite={write.status==="fulfilled"}/>;
}
