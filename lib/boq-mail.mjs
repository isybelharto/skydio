import nodemailer from 'nodemailer';
import path from 'node:path';
import { mkdir, open, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const money = value => 'Rp' + Number(value).toLocaleString('id-ID');
const email = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/u;
export const validRecipient = value => typeof value === 'string' && value.length <= 254 && email.test(value);
export const mailReady = () => ['SKYDIO_SMTP_HOST','SKYDIO_SMTP_USER','SKYDIO_SMTP_PASSWORD'].every(k=>Boolean(process.env[k])) && validRecipient(process.env.SKYDIO_MAIL_FROM || process.env.SKYDIO_SMTP_USER);

export function quotationMessage(row, to, from) {
  const title = String(row.title).replace(/[\r\n]+/g,' ');
  const rows = row.lines.map(line=>'<tr>'+[line.name,line.qty,line.unit,money(line.price),money(line.qty*line.price)].map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('');
  const html = '<!doctype html><html lang="id"><meta charset="utf-8"><title>'+escape(title)+'</title><style>body{max-width:820px;margin:48px auto;padding:20px;font:15px/1.6 Arial;color:#17251e}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #ddd}small{color:#56665d}</style><h2>SKYDIO</h2><small>Penawaran komersial · Revisi '+row.revision+'</small><h1>'+escape(title)+'</h1><p>'+escape(row.party)+'</p><table><thead><tr><th>Layanan</th><th>Jumlah</th><th>Satuan</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>'+rows+'</tbody></table><h2>Total '+money(row.amount)+'</h2></html>';
  return {from,to,subject:'Penawaran Skydio — '+title,
    text:'Yth. '+(row.party || 'Tim Klien')+',\n\nTerlampir penawaran '+title+' senilai '+money(row.amount)+'. Silakan membalas email ini untuk membahas rincian penawaran.\n\nTim Skydio',
    attachments:[{filename:'BOQ-'+row.id+'-v'+row.revision+'.html',content:html,contentType:'text/html; charset=utf-8'}]};
}

export async function draftMessage(message) {
  const result=await nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'}).sendMail({...message,headers:{'X-Unsent':'1'}});
  return result.message.toString('base64');
}

export async function sendQuotation(row, message, actor) {
  if(!mailReady()) throw Object.assign(new Error('Mailbox SMTP belum dikonfigurasi.'),{code:503});
  const port=Number(process.env.SKYDIO_SMTP_PORT || 465);
  const transport=nodemailer.createTransport({host:process.env.SKYDIO_SMTP_HOST,port,secure:port===465,requireTLS:true,
    auth:{user:process.env.SKYDIO_SMTP_USER,pass:process.env.SKYDIO_SMTP_PASSWORD},connectionTimeout:10000,socketTimeout:20000});
  await transport.verify();
  const dir=path.join(process.env.SKYDIO_CONTENT_DIR || path.resolve('.content'),'sales-mail');
  await mkdir(dir,{recursive:true,mode:0o700});
  const filename=path.join(dir,row.id+'-'+row.revision+'.json');
  const record={actor,recipient:message.to,revision:row.revision,started:new Date().toISOString(),state:'pending'};
  let file;
  try {file=await open(filename,'wx',0o600);}
  catch(e){if(e.code==='EEXIST') throw Object.assign(new Error('Pengiriman sudah tercatat untuk revisi ini. Periksa riwayat sebelum mengirim ulang.'),{code:409});throw e;}
  try {await file.writeFile(JSON.stringify(record));} finally {await file.close();}
  const persist=async changes=>{
    const temp=filename+'.'+randomUUID();
    await writeFile(temp,JSON.stringify({...record,...changes}),{mode:0o600});
    await rename(temp,filename);
  };
  try {
    const result=await transport.sendMail(message);
    await persist({state:'accepted',messageId:result.messageId,acceptedAt:new Date().toISOString()});
    return result.messageId;
  } catch(e) {
    await persist({state:'needs_review',errorCode:String(e.code||'unknown')});
    throw Object.assign(new Error('Status pengiriman perlu diperiksa pada mailbox dan log Sales.'),{code:502});
  } finally {transport.close();}
}
