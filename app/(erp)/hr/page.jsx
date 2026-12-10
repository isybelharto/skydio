import { requirePage } from "@/lib/erp/auth/page-guard";
import WorkPanel from "@/components/erp/WorkPanel";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default async function HrPage(){
  await requirePage("/hr");
  return <div className="grid gap-4">
    <div className="flex justify-end"><Button asChild variant="outline"><Link href="/hr/cash-advance">Pengajuan Cash Advance</Link></Button></div>
    <WorkPanel area="hr"/>
  </div>;
}
