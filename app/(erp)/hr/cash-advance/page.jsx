import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { workService } from "@/lib/erp/work.mjs";
import CashAdvancePanel from "@/components/erp/CashAdvancePanel";
import ModuleHeader from "@/components/erp/ModuleHeader";
import { Button } from "@/components/ui/button";

export default async function CashAdvancePage() {
  await requirePage("/hr/cash-advance");
  let data;
  try {
    data = await workService(erpRuntime(),await requireSession()).read("cash-advances");
  } catch(error) {
    if(error.status===403) notFound();
  }
  return <div className="erp-work">
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link href="/hr"><ArrowLeft aria-hidden="true"/>Human Resources</Link>
    </Button>
    <ModuleHeader title="Pengajuan Cash Advance" description="Ajukan uang muka untuk personel dan pantau keputusannya."/>
    {data?<CashAdvancePanel {...data}/>:<section role="alert">Daftar pengajuan belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.</section>}
  </div>;
}
