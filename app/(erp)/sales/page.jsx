import ModuleDashboard from '@/components/erp/ModuleDashboard';

export default async function Page({searchParams}) {
  return <ModuleDashboard id="sales" params={await searchParams}/>;
}
