import {createCipheriv,createDecipheriv,hkdfSync,randomBytes,randomUUID} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';

const aad=Buffer.from('skydio:mailbox-password:v1');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function location(env) {
  const path=env.ERP_MAILBOX_SETTINGS_FILE;
  if(!path)return null;
  if(!isAbsolute(path))fail(503,'Penyimpanan password mailbox belum dikonfigurasi.');
  return path;
}
function key(env) {
  const source=env.ERP_SESSION_KEY;
  if(typeof source!=='string'||!/^[A-Za-z0-9_-]+$/.test(source))fail(503,'Enkripsi password mailbox belum tersedia.');
  const bytes=Buffer.from(source,'base64url');
  if(bytes.length!==32||bytes.toString('base64url')!==source)fail(503,'Enkripsi password mailbox belum tersedia.');
  return Buffer.from(hkdfSync('sha256',bytes,Buffer.from('skydio-mailbox'),aad,32));
}
function assertAdmin(session) {if(session?.user?.accountType!=='super_admin')fail(403,'Pengaturan mailbox hanya tersedia untuk superuser.');}
export function validateMailboxPassword(password) {
  if(typeof password!=='string'||password.length<1||Buffer.byteLength(password)>512||/[\r\n\0]/.test(password))fail(400,'Password wajib diisi, maksimal 512 byte, tanpa baris baru.');
}
export function readMailboxSecret(env=process.env) {
  const path=location(env);
  if(!path||!existsSync(path))return {password:env.ERP_MAILBOX_PASSWORD||'',updatedAt:null,source:'server'};
  try {
    const stat=lstatSync(path);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4096||(stat.mode&0o077)!==0)throw new Error('Invalid settings file');
    const data=JSON.parse(readFileSync(path,'utf8'));
    if(data.version!==1||typeof data.updatedAt!=='string'||!Number.isFinite(Date.parse(data.updatedAt)))throw new Error('Invalid settings record');
    const iv=Buffer.from(data.iv,'base64url'),tag=Buffer.from(data.tag,'base64url');
    if(iv.length!==12||tag.length!==16)throw new Error('Invalid cipher');
    const decipher=createDecipheriv('aes-256-gcm',key(env),iv);decipher.setAAD(aad);decipher.setAuthTag(tag);
    const password=Buffer.concat([decipher.update(Buffer.from(data.ciphertext,'base64url')),decipher.final()]).toString('utf8');
    validateMailboxPassword(password);
    return {password,updatedAt:data.updatedAt,source:'erp'};
  } catch {fail(503,'Password mailbox tersimpan belum dapat dibaca. Hubungi admin server.');}
}
export function mailboxSettingsStatus(session,env=process.env) {
  assertAdmin(session);
  const data=readMailboxSecret(env);
  let editable=false;
  if(location(env)){try{key(env);editable=true;}catch{}}
  return {configured:Boolean(data.password),updatedAt:data.updatedAt,source:data.source,editable};
}
export function saveMailboxPassword(session,password,env=process.env) {
  assertAdmin(session);validateMailboxPassword(password);
  const path=location(env);
  if(!path)fail(503,'Penyimpanan password mailbox belum dikonfigurasi.');
  const parent=lstatSync(dirname(path));
  if(!parent.isDirectory()||parent.isSymbolicLink()||(parent.mode&0o077)!==0)fail(503,'Penyimpanan password mailbox belum aman. Hubungi admin server.');
  if(existsSync(path)&&lstatSync(path).isSymbolicLink())fail(503,'Penyimpanan password mailbox tidak valid.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(env),iv);cipher.setAAD(aad);
  const ciphertext=Buffer.concat([cipher.update(password,'utf8'),cipher.final()]);
  const updatedAt=new Date().toISOString();
  const record=JSON.stringify({version:1,updatedAt,iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),ciphertext:ciphertext.toString('base64url')});
  const temp=join(dirname(path),'.mailbox-'+randomUUID());
  try {
    const fd=openSync(temp,'wx',0o600);
    try {writeFileSync(fd,record);fsyncSync(fd);}finally{closeSync(fd);}
    renameSync(temp,path);
  } catch {fail(503,'Password belum dapat disimpan. Silakan coba lagi.');}
  finally {if(existsSync(temp))unlinkSync(temp);}
  return {saved:true,configured:true,updatedAt,source:'erp',editable:true};
}

export async function parseMailboxPassword(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))fail(415,'Format formulir tidak valid.');
  const length=request.headers.get('content-length');
  if(length&&(!/^\d+$/.test(length)||Number(length)>4096))fail(413,'Formulir terlalu besar.');
  if(!request.body)fail(400,'Formulir tidak valid.');
  const reader=request.body.getReader();let size=0;const chunks=[];
  try {for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();fail(413,'Formulir terlalu besar.');}chunks.push(Buffer.from(value));}}
  finally{reader.releaseLock();}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Formulir tidak valid.');}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('password'in body))fail(400,'Formulir password tidak valid.');
  validateMailboxPassword(body.password);return body.password;
}
