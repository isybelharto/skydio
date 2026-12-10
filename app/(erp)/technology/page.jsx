import ModuleDashboard from '@/components/erp/ModuleDashboard';

export default async function Page({searchParams}) {
  return <ModuleDashboard id="technology" params={await searchParams}/>;
}
