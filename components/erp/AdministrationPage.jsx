import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { ERP_ROUTES, ERP_SETTINGS } from "@/lib/erp/routes.mjs";
import { workService } from "@/lib/erp/work.mjs";
import ModulePermissions from "./ModulePermissions";
import JobDeskSettings from "./JobDeskSettings";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import ModuleHeader from "./ModuleHeader";

const summaries = {
  users: "Buat akun personel, ubah akses login, dan periksa riwayat sesi.",
  roles: "Kelola akses menu dan proyek per pengguna.",
  permissions: "Pilih pengguna, lalu centang modul yang boleh dibuka.",
  audit: "Lihat versi, rincian pembaruan ERP, dan kode commit."
};

export default async function AdministrationPage({ view, selectedMember }) {
  const item = ERP_SETTINGS.find(setting => setting.id === view);
  await requirePage(item?.path ?? ERP_ROUTES.settings);
  const title = item?.label ?? "Settings";
  const header = <ModuleHeader title={title} description={view === "settings" ? "Kelola akun, akses, dan Job desk." : summaries[view]}/>;
  if (view === "settings") return <div className="erp-work">
    {header}
    <JobDeskSettings/>
    <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-3">
      {ERP_SETTINGS.map(setting => <Card key={setting.id} className="min-w-0 gap-3 py-4">
        <CardContent className="grid gap-3">
          <h2 className="text-base font-semibold">{setting.label}</h2>
          <p className="text-muted-foreground">{summaries[setting.id]}</p>
          <Button asChild variant="outline" className="justify-self-start">
            <Link href={setting.path}>Buka {setting.label}<ArrowUpRight aria-hidden="true"/></Link>
          </Button>
        </CardContent>
      </Card>)}
    </div>
  </div>;

  const session = await requireSession();
  try {
    const data = await workService(erpRuntime(), session).read("permissions");
    return <div className="erp-work">{header}<ModulePermissions {...data} selectedMember={selectedMember}/></div>;
  } catch {
    return <div className="erp-work">{header}<section role="alert">Daftar akun dan izin belum tersedia. Muat ulang halaman untuk mencoba lagi.</section></div>;
  }
}
