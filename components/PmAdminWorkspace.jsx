import { ArrowRight, Building2, ChartNoAxesCombined, Clapperboard, FolderKanban, Users, WalletCards } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

const areas = [
  { id: 'project', title: 'Project', description: 'Kelola proyek klien dan dokumen produksi.', Icon: FolderKanban },
  { id: 'clients', title: 'Client', description: 'Kelola daftar dan informasi klien.', Icon: Building2 },
  { id: 'progress', title: 'Progress', description: 'Pantau pipeline, timeline, dan hasil QC.', Icon: ChartNoAxesCombined },
  { id: 'finance', title: 'Keuangan', description: 'Pantau nilai proyek dan penggunaan compute.', Icon: WalletCards },
  { id: 'team', title: 'Team', description: 'Kelola anggota, kontrak, dan akses PM.', Icon: Users },
];

export function PmAdminNav() {
  return <div id="superadmin-nav" className="studio-nav pm-admin-nav" hidden>
    {areas.map(({ id, title, Icon }) => <Button key={id} asChild variant="ghost">
      <a className="project sidebar-link" href={'#' + id} data-super-view={id}><Icon aria-hidden="true" />{title}</a>
    </Button>)}
  </div>;
}

export function PmAdminHome() {
  return <section id="superadmin-home" className="pm-admin-home" aria-labelledby="superadmin-title" hidden>
    <header className="pm-admin-heading">
      <div>
        <h1 id="superadmin-title">Ringkasan PM</h1>
        <p>Kelola pekerjaan klien dari persiapan hingga produksi.</p>
      </div>
      <Button asChild><a href="#project"><FolderKanban aria-hidden="true" />Buka proyek</a></Button>
    </header>
    <Card className="pm-admin-directory">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}><Clapperboard aria-hidden="true" />Ruang kerja produksi</CardTitle>
        <CardDescription>Pilih area yang ingin dikelola.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="pm-admin-areas">
          {areas.map(({ id, title, description, Icon }) => <li key={id}>
            <Button asChild variant="ghost">
              <a href={'#' + id}>
                <Icon aria-hidden="true" />
                <span><strong>{title}</strong><small>{description}</small></span>
                <ArrowRight aria-hidden="true" />
              </a>
            </Button>
          </li>)}
        </ul>
      </CardContent>
    </Card>
  </section>;
}
