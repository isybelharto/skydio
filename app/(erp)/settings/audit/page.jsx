import { requirePage } from "@/lib/erp/auth/page-guard";
import { ERP_ROUTES } from "@/lib/erp/routes.mjs";
import { updateHistory } from "@/lib/erp/update-history.mjs";
import ModuleHeader from "@/components/erp/ModuleHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function Page() {
  await requirePage(ERP_ROUTES.audit);
  return <div className="erp-work">
    <ModuleHeader title="Audit History" description="Riwayat pembaruan sistem SKYDIO ERP, dari yang terbaru."/>
    <section>
      <Table aria-label="Riwayat pembaruan ERP">
        <TableHeader><TableRow>
          <TableHead scope="col">Version</TableHead>
          <TableHead scope="col">Details Updates</TableHead>
          <TableHead scope="col">Commit Code</TableHead>
        </TableRow></TableHeader>
        <TableBody>{updateHistory.map(update => <TableRow key={update.title}>
          <TableHead scope="row" className="align-top whitespace-normal py-3">{update.version}</TableHead>
          <TableCell className="min-w-40 align-top whitespace-normal py-3">
            <strong>{update.title}</strong>
            <ul className="mt-1 text-muted-foreground">
              {update.details.map(detail => <li key={detail}>{detail}</li>)}
            </ul>
          </TableCell>
          <TableCell className="align-top whitespace-normal py-3">
            {update.commit ? <code>{update.commit}</code> : <span className="text-muted-foreground">Tanpa commit</span>}
          </TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </section>
  </div>;
}
