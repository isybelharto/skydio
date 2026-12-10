import AdministrationPage from "@/components/erp/AdministrationPage";

export default async function Page({ searchParams }) {
  const { member } = await searchParams ?? {};
  return <AdministrationPage view="permissions" selectedMember={member}/>;
}
