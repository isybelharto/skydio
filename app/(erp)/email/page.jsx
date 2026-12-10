import { requirePage } from "@/lib/erp/auth/page-guard";
import { mailboxConfiguration } from "@/lib/erp/mailbox.mjs";
import EmailWorkspace from "@/components/erp/EmailWorkspace";

export default async function Page() {
  await requirePage("/email");
  const settings=mailboxConfiguration();
  return <div className="erp-work">
    <EmailWorkspace {...settings}/>
  </div>;
}
