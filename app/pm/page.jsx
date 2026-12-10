import ConnectedWorkspace from './connected-workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Skydio PM · Ruang kerja' };

export default async function PMPage() {
  return <ConnectedWorkspace />;
}

