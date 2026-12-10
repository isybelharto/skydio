import { MAIL_LIMITS, safeAttachmentName, validateAttachmentMetadata } from './mail-attachment-policy.mjs';

const fail = (status,message) => { throw Object.assign(new Error(message), {status}); };
async function readBounded(request, limit) {
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) fail(413, 'Ukuran unggahan melebihi batas email.');
  if (!request.body) fail(400, 'Formulir tidak valid.');
  const reader = request.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); fail(413, 'Ukuran unggahan melebihi batas email.'); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, size);
}

export async function parseEmailSubmission(request) {
  const type = request.headers.get('content-type') || '';
  const multipart = /^multipart\/form-data\s*;/i.test(type);
  if (!multipart && !/^application\/json(?:\s*;|$)/i.test(type)) fail(415, 'Format formulir tidak didukung.');
  const bytes = await readBounded(request, multipart ? MAIL_LIMITS.requestBytes : 128 * 1024);
  if (!multipart) {
    let body;
    try { body = JSON.parse(bytes.toString('utf8')); } catch { fail(400, 'Formulir tidak valid.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Formulir tidak valid.');
    if ('attachments' in body) fail(400, 'Lampiran harus diunggah melalui formulir file.');
    return {to:body.to, subject:body.subject, text:body.text, replyTo:body.replyTo??null, attachments:[]};
  }
  let form;
  try { form = await new Response(bytes, {headers:{'Content-Type':type}}).formData(); }
  catch { fail(400, 'Formulir unggahan tidak valid.'); }
  for (const key of form.keys()) if (!['to','subject','text','attachments','replyTo'].includes(key)) fail(400, 'Field email tidak valid.');
  const body = {};
  for (const name of ['to','subject','text']) {
    if (form.getAll(name).length !== 1 || typeof form.get(name) !== 'string') fail(400, 'Formulir email tidak valid.');
    body[name] = form.get(name);
  }
  const files = form.getAll('attachments');
  if(form.has('replyTo')) {
    if(form.getAll('replyTo').length!==1||typeof form.get('replyTo')!=='string')fail(400,'Konteks balasan tidak valid.');
    try {body.replyTo=JSON.parse(form.get('replyTo'));}catch{fail(400,'Konteks balasan tidak valid.');}
  }
  if (files.some(file => typeof file === 'string' || typeof file.arrayBuffer !== 'function')) fail(400, 'Lampiran tidak valid.');
  const metadata = validateAttachmentMetadata(files);
  body.attachments = await Promise.all(files.map(async (file,index) => ({...metadata[index], content:Buffer.from(await file.arrayBuffer())})));
  return body;
}

export function attachmentResponse(file) {
  const filename = safeAttachmentName(file.filename);
  const ascii = filename.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
  return new Response(new Uint8Array(file.content), {headers:{
    'Content-Type':'application/octet-stream',
    'Content-Disposition':`attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
    'Content-Length':String(file.content.length), 'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'none'; sandbox"
  }});
}
