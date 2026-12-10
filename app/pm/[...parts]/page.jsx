import { notFound } from 'next/navigation';
import ConnectedWorkspace from '../connected-workspace';
import { readPmRoute } from '../../../lib/pm-routes';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Skydio PM · Ruang kerja' };

export default async function ModulePage({ params }) {
  const route = readPmRoute((await params).parts);
  if (!route) notFound();
  return <ConnectedWorkspace route={route}/>;
}

