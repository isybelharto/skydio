import { requirePage } from "@/lib/erp/auth/page-guard";
import WorkPanel from "@/components/erp/WorkPanel";
export default async function UsersPage(){
  await requirePage("/settings/users");
  return <WorkPanel area="accounts"/>;
}
