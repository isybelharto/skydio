import { attachmentResponse, parseEmailSubmission } from './mail-submission.mjs';
import { mailboxSettingsStatus,saveMailboxPassword,parseMailboxPassword } from './mailbox-settings.mjs';

const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export function createEmailHandler({getRuntime,getCookies,createMailbox}) {
  return async function handle(request) {
    try {
      const runtime = getRuntime();
      if (request.method === 'POST') {
        const upload = /^multipart\/form-data\s*;/i.test(request.headers.get('content-type') || '');
        runtime.origins.assertMutationRequest(request, {upload});
      }
      const session = await runtime.auth.authenticate(runtime.cookies.read(await getCookies()));
      if(new URL(request.url).searchParams.get('settings')==='1') {
        if(request.method==='GET')return reply(mailboxSettingsStatus(session));
        // Authorize before consuming any credential from the request body.
        if(session?.user?.accountType!=='super_admin')return reply({error:'Pengaturan mailbox hanya tersedia untuk superuser.'},403);
        return reply(saveMailboxPassword(session,await parseMailboxPassword(request)));
      }
      const mail = createMailbox(session);
      if (request.method === 'GET') {
        const params = new URL(request.url).searchParams;
        const id = params.get('message');
        const attachment = params.get('attachment');
        const folder = params.get('folder') || 'inbox';
        if (!['inbox','sent'].includes(folder)) return reply({error:'Folder tidak valid.'},400);
        if (attachment !== null) {
          if (id === null) return reply({error:'Pesan tidak valid.'},400);
          return attachmentResponse(await mail.attachment(id,attachment,folder));
        }
        return reply(id === null ? await mail.inbox(folder) : await mail.message(id,folder));
      }
      return reply(await mail.send(await parseEmailSubmission(request)));
    } catch (error) {
      return reply({error:error.status ? error.message : 'Layanan email belum tersedia.'},error.status || 503);
    }
  };
}
