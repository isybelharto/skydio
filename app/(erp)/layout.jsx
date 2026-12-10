import { getErpNavigation, requireSession } from '@/lib/erp/auth/page-guard';
import "../../styles/erp-v2.css";
import "../../components/team-workspace.css";

import ErpShell from "@/components/erp/ErpShell";

export default async function ErpLayout({ children }) {
  const { user } = await requireSession();
  const modules = await getErpNavigation().catch(() => []);
  return <ErpShell trackUsage={user.member} isSuperuser={user.accountType === "super_admin"} modules={modules}>{children}</ErpShell>;
}
