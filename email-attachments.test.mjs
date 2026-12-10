import test from 'node:test';
import assert from 'node:assert/strict';
import { Duplex } from 'node:stream';
import nodemailer from 'nodemailer';
import { simpleParser } from 'mailparser';
import { mailbox, imapConnection } from './lib/erp/mailbox.mjs';
import { MAIL_LIMITS, validateAttachmentMetadata, safeAttachmentName } from './lib/erp/mail-attachment-policy.mjs';
import { parseEmailSubmission, attachmentResponse } from './lib/erp/mail-submission.mjs';
import { createEmailHandler } from './lib/erp/mail-http.mjs';
import { createOriginPolicy } from './lib/erp/auth/origin.mjs';

const session={user:{accountType:'super_admin'}};
const env={ERP_MAILBOX_PASSWORD:'synthetic-only'};
const binary=Buffer.from([0,255,128,13,10,42,0,1]);
const fields={to:'qa@example.test',subject:'Synthetic attachment',text:'Synthetic body'};
const rawMail=async()=> (await nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail({from:'sender@example.test',...fields,attachments:[{filename:'Laporan 日本.pdf',content:binary},{filename:'table.csv',content:Buffer.from('a,b\n1,2')}]})).message;
const fakeImap=raw=>async(_,run)=>run(async command=>command.includes('RFC822.SIZE')?{lines:[`* 1 FETCH (UID 103 RFC822.SIZE ${raw.length})`],literals:[]}:{lines:[],literals:[{context:`* 1 FETCH (UID 103 BODY[] {${raw.length}}`,buffer:raw,value:raw.toString('utf8')}]});
const status=expected=>error=>error.status===expected;
const multipart=(files,extra)=>{const form=new FormData();for(const [key,value] of Object.entries(fields))form.append(key,value);for(const file of files)form.append('attachments',new File([file.content],file.name,{type:'application/octet-stream'}));if(extra)extra(form);return new Request('http://local.test/api/erp-email',{method:'POST',body:form});};

test('upload supports multiple files and preserves binary content',async()=>{
 const body=await parseEmailSubmission(multipart([{name:'test.pdf',content:binary},{name:'other.csv',content:'a,b'}]));
 assert.equal(body.attachments.length,2);assert.deepEqual(body.attachments[0].content,binary);assert.equal(body.attachments[0].contentType,'application/pdf');
});
test('legacy JSON text email remains supported',async()=>{const body=await parseEmailSubmission(new Request('http://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)}));assert.equal(body.text,fields.text);assert.deepEqual(body.attachments,[]);});
test('JSON cannot inject paths or remote attachment URLs',async()=>{await assert.rejects(parseEmailSubmission(new Request('http://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,attachments:[{path:'/etc/passwd',href:'https://example.test'}]})})),status(400));});
test('rejects forbidden extension, empty file and invalid count',()=>{
 assert.throws(()=>validateAttachmentMetadata([{name:'script.html',size:10}]),status(400));
 assert.throws(()=>validateAttachmentMetadata([{name:'empty.pdf',size:0}]),status(400));
 assert.throws(()=>validateAttachmentMetadata(Array.from({length:6},()=>({name:'x.pdf',size:1}))),status(400));
});
test('enforces per-file and total byte limits',()=>{
 assert.throws(()=>validateAttachmentMetadata([{name:'x.pdf',size:MAIL_LIMITS.fileBytes+1}]),status(413));
 assert.throws(()=>validateAttachmentMetadata(Array.from({length:3},()=>({name:'x.pdf',size:MAIL_LIMITS.fileBytes}))),status(413));
 assert.equal(validateAttachmentMetadata(Array.from({length:2},()=>({name:'x.pdf',size:MAIL_LIMITS.fileBytes}))).length,2);
});
test('rejects duplicate fields and text masquerading as file',async()=>{
 await assert.rejects(parseEmailSubmission(multipart([],form=>form.append('to','other@example.test'))),status(400));
 await assert.rejects(parseEmailSubmission(multipart([],form=>form.append('attachments','/etc/passwd'))),status(400));
});
test('bounded reader rejects oversized Content-Length before reading',async()=>{
 await assert.rejects(parseEmailSubmission(new Request('http://local.test',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':'99999999'},body:'{}'})),status(413));
});
test('bounded reader rejects chunked body without Content-Length',async()=>{
 const body=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(129*1024));controller.close();}});
 await assert.rejects(parseEmailSubmission(new Request('http://local.test',{method:'POST',duplex:'half',headers:{'Content-Type':'application/json'},body})),status(413));
});
test('rejects malformed multipart and unsupported content type',async()=>{
 await assert.rejects(parseEmailSubmission(new Request('http://local.test',{method:'POST',headers:{'Content-Type':'multipart/form-data; boundary=x'},body:'bad'})),status(400));
 await assert.rejects(parseEmailSubmission(new Request('http://local.test',{method:'POST',body:'bad'})),status(415));
});
test('SMTP receives only buffers; MIME round trip preserves attachments',async()=>{
 let captured,wire,closed=false;
 const mail=mailbox(session,{env,createTransport:options=>{assert.equal(options.disableFileAccess,true);assert.equal(options.disableUrlAccess,true);return {async sendMail(message){captured=message;wire=(await nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail(message)).message;return {accepted:['qa@example.test']};},close(){closed=true;}};}});
 await mail.send({...fields,attachments:[{filename:'a.pdf',content:binary,path:'/etc/passwd',href:'https://example.test'}]});
 assert.equal(closed,true);assert.equal(captured.attachments[0].path,undefined);assert.equal(captured.attachments[0].href,undefined);
 const parsed=await simpleParser(wire);assert.deepEqual(parsed.attachments[0].content,binary);
});
test('invalid files rejected before SMTP transport is constructed',async()=>{
 let called=false;const mail=mailbox(session,{env,createTransport(){called=true;throw Error('must not run');}});
 await assert.rejects(mail.send({...fields,attachments:[{filename:'x.pdf',content:{path:'/etc/passwd'}}]}),status(400));assert.equal(called,false);
});
test('message lists metadata without attachment bytes; download is byte-exact',async()=>{
 const raw=await rawMail();const mail=mailbox(session,{env,readImap:fakeImap(raw)});const message=await mail.message('103');
 assert.equal(message.attachments.length,2);assert.equal(message.attachments[0].content,undefined);assert.equal(message.attachments[0].filename,'Laporan 日本.pdf');
 const file=await mail.attachment('103',message.attachments[0].id);assert.deepEqual(file.content,binary);
 await assert.rejects(mail.attachment('103','0-0000000000000000'),status(404));
});
test('invalid identifiers rejected before any IMAP access',async()=>{
 let called=false;const mail=mailbox(session,{env,readImap(){called=true;throw Error('must not run');}});
 await assert.rejects(mail.message('103\r\nLOGOUT'),status(400));await assert.rejects(mail.attachment('103','../../file'),status(400));assert.equal(called,false);
});
test('non-superuser cannot read, send or download',()=>{assert.throws(()=>mailbox({user:{accountType:'pm'}},{env}),status(403));});
test('rejects oversized incoming message before fetching body',async()=>{
 let bodyRead=false;const mail=mailbox(session,{env,readImap:async(_,run)=>run(async command=>{if(!command.includes('RFC822.SIZE'))bodyRead=true;return {lines:[`* 1 FETCH (UID 103 RFC822.SIZE ${MAIL_LIMITS.rawMessageBytes+1})`]};})});
 await assert.rejects(mail.message('103'),status(413));assert.equal(bodyRead,false);
});
test('rejects truncated raw message instead of offering corrupt attachments',async()=>{
 const raw=await rawMail();const mail=mailbox(session,{env,readImap:async(_,run)=>run(async command=>command.includes('RFC822.SIZE')?{lines:[`* 1 FETCH (RFC822.SIZE ${raw.length+1})`]}:{literals:[{context:'BODY[]',buffer:raw}]})});
 await assert.rejects(mail.message('103'),status(502));
});
test('safe download headers and UTF-8 filename preserve bytes',async()=>{
 const response=attachmentResponse({filename:'../../日本\r\n"test.pdf',content:binary});
 assert.equal(response.headers.get('Content-Type'),'application/octet-stream');assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.match(response.headers.get('Content-Disposition'),/filename\*=UTF-8''/);assert.ok(!/[\r\n]/.test(response.headers.get('Content-Disposition')));assert.deepEqual(Buffer.from(await response.arrayBuffer()),binary);assert.ok(!safeAttachmentName('../a.pdf').includes('/'));
});
test('HTTP keeps origin/auth checks ahead of upload parsing and downloads',async()=>{
 let accessed=false;const createMailbox=()=>{accessed=true;throw Error('must not run');};
 const runtime={origins:{assertMutationRequest(){throw Object.assign(Error('origin denied'),{status:403});}},cookies:{read(){}},auth:{authenticate(){throw Object.assign(Error('login required'),{status:401});}}};
 const handler=createEmailHandler({getRuntime:()=>runtime,getCookies:async()=>({}),createMailbox});
 assert.equal((await handler(multipart([]))).status,403);assert.equal((await handler(new Request('http://local.test/api/erp-email?message=103&attachment=0-0000000000000000'))).status,401);assert.equal(accessed,false);
});
test('HTTP authenticated multipart send and attachment download use mock mailbox',async()=>{
 let sent;const runtime={origins:{assertMutationRequest(){}},cookies:{read(){return 'synthetic-token';}},auth:{authenticate(){return session;}}};
 const handler=createEmailHandler({getRuntime:()=>runtime,getCookies:async()=>({}),createMailbox:()=>({send:async body=>{sent=body;return {sent:true};},attachment:async()=>({filename:'test.pdf',content:binary})})});
 assert.equal((await handler(multipart([{name:'a.pdf',content:binary}]))).status,200);assert.deepEqual(sent.attachments[0].content,binary);
 const response=await handler(new Request('http://local.test/api/erp-email?message=103&attachment=0-0000000000000000'));assert.deepEqual(Buffer.from(await response.arrayBuffer()),binary);
});
test('real existing origin policy allows email uploads only from the trusted origin',async()=>{
 let sends=0;const runtime={origins:createOriginPolicy(),cookies:{read(){return 'synthetic-token';}},auth:{authenticate(){return session;}}};
 const handler=createEmailHandler({getRuntime:()=>runtime,getCookies:async()=>({}),createMailbox:()=>({send:async()=>{sends++;return {sent:true};}})});
 const trusted=multipart([{name:'a.pdf',content:binary}]);trusted.headers.set('origin','https://erp.skydio.id');trusted.headers.set('sec-fetch-site','same-origin');
 assert.equal((await handler(trusted)).status,200);
 const external=multipart([]);external.headers.set('origin','https://attacker.example');assert.equal((await handler(external)).status,403);
 assert.equal((await handler(multipart([]))).status,403);assert.equal(sends,1);
});
test('IMAP literal reader preserves arbitrary binary across chunk boundaries',async()=>{
 class Socket extends Duplex{_read(){} _write(chunk,encoding,callback){const tag=chunk.toString().split(' ')[0];if(chunk.toString().includes('UID FETCH')){const response=Buffer.concat([Buffer.from('* 1 FETCH (UID 103 BODY[] {'+binary.length+'}\r\n'),binary,Buffer.from('\r\n)\r\n'+tag+' OK done\r\n')]);for(let index=0;index<response.length;index+=3)this.push(response.subarray(index,index+3));}else this.push(tag+' OK done\r\n');callback();}}
 const socket=new Socket();socket.push('* OK mock IMAP\r\n');const result=await imapConnection('synthetic',command=>command('UID FETCH 103 (BODY.PEEK[])'),()=>socket);assert.deepEqual(result.literals[0].buffer,binary);
});
