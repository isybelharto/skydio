import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage, requireSession } from "@/lib/erp/auth/page-guard";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { modules, balance, invoiceState, rupiah } from "@/lib/erp-model";
import ModuleProjectDetails from "./ModuleProjectDetails";
import { moduleSections } from "@/lib/erp/project-sections.mjs";
import ModuleHeader from "./ModuleHeader";
import SharedRecordEditor from "./SharedRecordEditor";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Badge } from "../ui/badge";

const descriptions = {
  operations: "Agenda keputusan dan risiko yang perlu ditindaklanjuti.",
  finance: "Anggaran, biaya produksi, dan tagihan klien.",
  marketing: "Prospek dan kampanye pemasaran.",
  sales: "Peluang, permintaan penawaran, dan BOQ klien.",
  technology: "Kuota produksi dan antrean render.",
};

const total = (rows, field) => rows.reduce((sum,row) => sum + (Number(row[field]) || 0), 0);
function metricsFor(id, rows) {
  const count = (kind, test = () => true) => rows.filter(row => row.kind === kind && test(row)).length;
  if (id === "finance") {
    const issued = kind => rows.filter(row => row.kind === kind && row.status === "Terbit");
    return [["Anggaran terbit", rupiah(total(issued("Anggaran"), "amount"))],
      ["Biaya terbit", rupiah(total(issued("Biaya"), "amount"))],
      ["Piutang invoice", rupiah(issued("Invoice").reduce((sum,row) => sum + balance(row), 0))]];
  }
  if (id === "operations") return [["Keputusan terbuka",count("Keputusan",r=>r.status!=="Selesai")],
    ["Risiko terbuka",count("Risiko",r=>r.status!=="Selesai")],["Selesai",rows.filter(r=>r.status==="Selesai").length]];
  if (id === "marketing") return [["Prospek",count("Prospek")],["Prospek berkualifikasi",count("Prospek",r=>r.status==="Berkualifikasi")],["Kampanye",count("Kampanye")]];
  if (id === "sales") return [["Peluang",count("Peluang")],["RFQ",count("RFQ")],["BOQ aktif",count("BOQ",r=>!["Menang","Kalah"].includes(r.status))]];
  return [["Catatan kuota",count("Kuota")],["Menunggu render",count("Antrean render",r=>r.status==="Antrean")],
    ["Render terhambat",count("Antrean render",r=>r.status==="Terhambat")]];
}

function dateLabel(value) {
  return value ? new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(value)) : "—";
}

export default async function ModuleDashboard({ id, params }) {
  const project = params?.project;
  if (project !== undefined && (typeof project !== "string" || !/^[\w-]{1,180}$/.test(project))) notFound();
  const path = "/" + id;
  await requirePage(path, project);
  const session = await requireSession();
  const { client } = erpRuntime();
  const module = modules[id];
  const website = id === "website";
  const supportsWrite = ["sales","finance","technology"].includes(id);
  const superuser = session.user.accountType==="super_admin";
  const canWrite = scope=>supportsWrite&&(superuser||editScopes.includes("")||editScopes.includes(scope));
  let editScopes=[];
  const kinds = module.kinds || [];
  const kind = kinds.includes(params?.jenis) ? params.jenis : "";
  const maxRows = 100;
  const sections=moduleSections[id];
  let rows, projects=[];
  try {
    const query = new URLSearchParams({
      select: "id,title,kind,status,party,due_date,amount,paid,notes,revision,project_id,source_id,lines",
      module: "eq." + id, order:"created_at.desc,id.asc", limit:String(maxRows+1)
    });
    if (project) query.set("project_id","eq." + project);
    const endpoint = website ? "/rest/v1/landing_portfolio?select=id,title,category&published=eq.true&order=sort_order,id&limit=101" :
      "/rest/v1/erp_work_items?" + query.toString();
    rows = await client.request(endpoint,{token:session.token});
    if(supportsWrite&&!superuser){
      const grants=await client.request("/rest/v1/erp_module_grants?select=project_id&can_edit=eq.true&module=eq."+id,{token:session.token});
      editScopes=grants.map(grant=>grant.project_id);
    }
    if(sections && session.user.accountType==="super_admin"){
      const docs=await client.request("/rest/v1/project_studio_documents?select=payload&document=eq.studio&owner_id=eq."+session.user.id,{token:session.token});
      projects=(docs[0]?.payload?.clientProjects||[]).filter(row=>!row.archivedAt).map(({id,name})=>({id,name}));
    }
  } catch {
    return <div className="erp-work"><ModuleHeader title={module.label} description={descriptions[id] || "Konten publik Skydio."}/>
      <section role="alert">Data modul belum tersedia. Muat ulang halaman untuk mencoba lagi.</section></div>;
  }
  const limited = rows.length > maxRows;
  const recent = rows.slice(0,maxRows);
  const filtered = kind ? recent.filter(row=>row.kind===kind) : recent;
  const showAmount = id==="finance" || id==="sales";
  const href = value => path + "?" + new URLSearchParams({...project&&{project},...value&&{jenis:value}}).toString();
  return <div className="erp-work">
    <ModuleHeader title={module.label} description={website ? "Portofolio yang tampil di situs publik." : descriptions[id]}
      metrics={website ? [["Karya terbit", limited ? maxRows+"+" : recent.length]] : metricsFor(id,recent)}/>
    {sections&&session.user.accountType==="super_admin"&&<ModuleProjectDetails sections={sections} projects={projects} initialProject={project}/>}
    {limited && <p className="module-note">Ringkasan dan filter mencakup {maxRows} catatan terbaru.</p>}
    <section>
      <div className="module-toolbar"><h2>{website ? "Portofolio terbit" : "Catatan terbaru"}</h2>
        {website && <a href="https://adm.skydio.id/admin/landing">Buka editor Website ↗</a>}
        {canWrite(project??"")&&<SharedRecordEditor module={id} project={project} superuser={superuser}/>}
      </div>
      {!website && <nav aria-label="Jenis catatan" className="module-filters">
        {["",...kinds].map(value=><Link key={value} href={href(value)} aria-current={kind===value?"page":undefined}>{value||"Semua jenis"}</Link>)}
      </nav>}
      {filtered.length ? <Table>
        <TableHeader><TableRow>
          <TableHead>{website ? "Karya" : "Nama / referensi"}</TableHead><TableHead>{website?"Kategori":"Jenis"}</TableHead>
          {!website && <><TableHead>Status</TableHead><TableHead>Tenggat</TableHead>{showAmount&&<TableHead>Nilai</TableHead>}</>}
          {supportsWrite&&<TableHead>Aksi</TableHead>}
        </TableRow></TableHeader>
        <TableBody>{filtered.map(row=><TableRow key={row.id}>
          <TableCell><strong>{row.title}</strong>{row.party&&<small className="module-party">{row.party}</small>}</TableCell>
          <TableCell>{website?row.category:row.kind}</TableCell>
          {!website&&<><TableCell><Badge variant="secondary">{row.kind==="Invoice"?invoiceState(row):row.status}</Badge></TableCell>
            <TableCell>{dateLabel(row.due_date)}</TableCell>{showAmount&&<TableCell>{rupiah(row.amount)}</TableCell>}</>}
          {supportsWrite&&<TableCell>{canWrite(row.project_id)&&(superuser||id!=="sales"||!["Disetujui","Dikirim","Menang"].includes(row.status))&&
            <SharedRecordEditor module={id} row={row} superuser={superuser}/>}</TableCell>}
        </TableRow>)}</TableBody>
      </Table> : <p className="module-empty">{kind ? "Belum ada catatan untuk jenis ini." : website ? "Belum ada karya yang diterbitkan." : "Belum ada catatan pada cakupan ini."}</p>}
    </section>
  </div>;
}
