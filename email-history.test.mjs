import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import {Duplex} from 'node:stream';
import {mailbox,imapConnection} from './lib/erp/mailbox.mjs';
import {messageIds,sentFolder,threadSearch} from './lib/erp/mail-thread.mjs';
import {parseEmailSubmission} from './lib/erp/mail-submission.mjs';
const session={user:{accountType:'super_admin'}},env={ERP_MAILBOX_PASSWORD:'synthetic'};
const original={messageId:'<original@example.test>',from:'client@example.test',to:'bell@skydio.id',subject:'Project',text:'Original text',date:new Date('2026-12-01T00:00:00Z')};
const reply={messageId:'<reply@example.test>',from:'bell@skydio.id',to:'client@example.test',subject:'Re: Project',html:'<p>Reply <b>HTML only</b></p><blockquote>Original text</blockquote>',inReplyTo:original.messageId,references:[original.messageId],date:new Date('2026-12-02T00:00:00Z')};
async function mockStore({appendFailure=false}={}) {
 const transport=nodemailer.createTransport({streamTransport:true,buffer:true});
 const folders={INBOX:new Map([['101',(await transport.sendMail(original)).message],['102',(await transport.sendMail({messageId:'<unrelated@example.test>',from:'other@example.test',to:'bell@skydio.id',subject:'Re: Project',text:'Unrelated'})).message]]),Sent:new Map([['201',(await transport.sendMail(reply)).message]])};
 const calls=[];
 const readImap=async(_,run)=>{let folder='INBOX';return run(async(command,literal)=>{
  calls.push(command);
  if(command.startsWith('LIST'))return {lines:['* LIST (\\Sent) "/" "Sent"'],literals:[]};
  if(command.startsWith('EXAMINE')){folder=command.includes('Sent')?'Sent':'INBOX';return {lines:[],literals:[]};}
  if(command.startsWith('APPEND')){if(appendFailure)throw Error('mock append failed');folders.Sent.set('202',literal);return {lines:[],literals:[]};}
  if(command.startsWith('UID SEARCH'))return {lines:['* SEARCH '+[...folders[folder].keys()].join(' ')],literals:[]};
  const ids=command.match(/^UID FETCH ([\d,]+)/)?.[1].split(',')||[];
  if(command.includes('HEADER.FIELDS'))return {lines:[],literals:ids.filter(id=>folders[folder].has(id)).map(id=>{const raw=folders[folder].get(id);return {context:`* 1 FETCH (UID ${id} RFC822.SIZE ${raw.length} BODY[HEADER.FIELDS]`,value:raw.subarray(0,raw.indexOf('\r\n\r\n')).toString()};})};
  if(command.includes('RFC822.SIZE'))return {lines:ids.map(id=>`* 1 FETCH (UID ${id} RFC822.SIZE ${folders[folder].get(id).length})`),literals:[]};
  return {lines:[],literals:ids.map(id=>({context:`UID ${id} BODY[]`,buffer:folders[folder].get(id)}))};
 });};
 return {readImap,folders,calls};
}
test('HTML-only reply becomes safe plain text and links original across Sent/Inbox',async()=>{
 const store=await mockStore();const mail=mailbox(session,{env,readImap:store.readImap});const result=await mail.message('201','sent');
 assert.match(result.text,/Reply HTML only/);assert.ok(!result.text.includes('<p>'));assert.equal(result.conversation.length,1);assert.equal(result.conversation[0].messageId,original.messageId);assert.equal(result.replyAddress,'client@example.test');
});
test('original displays related reply but never merges same-subject unrelated email',async()=>{
 const store=await mockStore();const result=await mailbox(session,{env,readImap:store.readImap}).message('101');assert.equal(result.conversation.length,1);assert.equal(result.conversation[0].folder,'sent');assert.match(result.conversation[0].text,/HTML only/);
});
test('reply uses server-resolved Message-ID and References',async()=>{
 const store=await mockStore();let sent;
 const mail=mailbox(session,{env,readImap:store.readImap,createTransport:()=>({async sendMail(value){sent=value;return {accepted:['client@example.test']};},close(){}})});
 const result=await mail.send({to:'client@example.test',subject:'Re: Project',text:'A new response',replyTo:{id:'101',folder:'inbox'}});
 assert.equal(sent.inReplyTo,original.messageId);assert.deepEqual(sent.references,[original.messageId]);assert.match(sent.messageId,/@skydio.id>$/);assert.equal(result.sent,true);
});
test('invalid reply folder/id rejected before SMTP',async()=>{
 let called=false;const mail=mailbox(session,{env,createTransport(){called=true;}});
 await assert.rejects(mail.send({to:'client@example.test',subject:'Re: Project',text:'reply',replyTo:{id:'1\r\nLOGOUT',folder:'inbox'}}),e=>e.status===400);assert.equal(called,false);
});
test('SMTP success with failed Sent archive returns warning without retry error',async()=>{
 let smtp=0;const mail=mailbox(session,{env,readImap:async()=>{throw Error('mock archive unavailable');},createTransport:()=>({async sendMail(){smtp++;return {accepted:['client@example.test']};},close(){}})});
 const result=await mail.send({to:'client@example.test',subject:'Project',text:'reply'});assert.equal(result.sent,true);assert.equal(result.historySaved,false);assert.match(result.warning,/Jangan kirim ulang/);assert.equal(smtp,1);
});
test('outgoing Sent copy is appended only when Message-ID is absent',async()=>{
 let appended;const mail=mailbox(session,{env,readImap:async(_,run)=>run(async(command,raw)=>command.startsWith('LIST')?{lines:['* LIST (\\Sent) "/" "Sent"']}:command.startsWith('UID SEARCH')?{lines:['* SEARCH']}:(command.startsWith('APPEND')?(appended=raw,{lines:[]}):{lines:[]})),createTransport:()=>({async sendMail(){return {accepted:['client@example.test']};},close(){}})});
 const result=await mail.send({to:'client@example.test',subject:'Project',text:'saved copy'});assert.equal(result.historySaved,true);assert.ok(Buffer.isBuffer(appended));assert.match(appended.toString(),/Message-ID:/);assert.match(appended.toString(),/saved copy/);
});
test('history failure does not hide the current message',async()=>{
 const store=await mockStore();const readImap=async(pass,run)=>store.readImap(pass,command=>run(async(...args)=>{if(args[0].startsWith('LIST'))throw Error('mock failure');return command(...args);}));
 const result=await mailbox(session,{env,readImap}).message('101');assert.equal(result.text.trim(),'Original text');assert.match(result.historyNotice,/belum dapat dimuat/);
});
test('JSON and multipart retain reply context',async()=>{
 const body={to:'client@example.test',subject:'Re',text:'body',replyTo:{id:'101',folder:'inbox'}};
 assert.deepEqual((await parseEmailSubmission(new Request('http://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))).replyTo,body.replyTo);
 const form=new FormData();for(const [key,value]of Object.entries(body))form.append(key,key==='replyTo'?JSON.stringify(value):value);
 assert.deepEqual((await parseEmailSubmission(new Request('http://local.test',{method:'POST',body:form}))).replyTo,body.replyTo);
});
test('folder discovery respects special-use flag and threading rejects injected ids',()=>{
 assert.equal(sentFolder({lines:['* LIST (\\Sent) "/" "INBOX.Sent Items"']}),'INBOX.Sent Items');assert.deepEqual(messageIds('<x@example.test>\r\nLOGOUT'),['<x@example.test>']);assert.ok(!threadSearch(new Set(messageIds('<x@example.test>\r\nLOGOUT'))).includes('\r'));
});
test('IMAP APPEND waits for continuation and transmits exact bytes',async()=>{
 const raw=Buffer.from([0,255,10,42]);let tag,upload,commandStage=true;
 class Socket extends Duplex{_read(){} _write(chunk,encoding,cb){if(!commandStage){if(!upload){upload=Buffer.from(chunk);}else {this.push(tag+' OK appended\r\n');commandStage=true;}cb();return;}const command=chunk.toString();tag=command.split(' ')[0];if(command.includes('APPEND')){commandStage=false;this.push('+ continue\r\n');}else this.push(tag+' OK done\r\n');cb();}}
 const socket=new Socket();socket.push('* OK mock\r\n');await imapConnection('synthetic',command=>command('APPEND "Sent" (\\Seen)',raw),()=>socket);assert.deepEqual(upload,raw);
});
