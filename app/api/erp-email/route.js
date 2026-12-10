import { cookies } from "next/headers";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import { mailbox } from "@/lib/erp/mailbox.mjs";
import { createEmailHandler } from "@/lib/erp/mail-http.mjs";

export const runtime = "nodejs";
const handle = createEmailHandler({getRuntime:erpRuntime,getCookies:cookies,createMailbox:mailbox});
export {handle as GET,handle as POST};
