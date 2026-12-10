import tls from "node:tls";
import nodemailer from "nodemailer";
import { simpleParser } from "mailparser";
import { createHash, randomUUID } from "node:crypto";
import { THREAD_LIMITS, messageIds, quoteImap, relatedMessage, searchUids, sentFolder, threadSearch } from "./mail-thread.mjs";
import { MAIL_LIMITS, safeAttachmentName, validateAttachmentMetadata } from "./mail-attachment-policy.mjs";
import { AuthServiceError } from "./auth/supabase.mjs";
import { validRecipient } from "../boq-mail.mjs";
import { readMailboxSecret } from "./mailbox-settings.mjs";

const address="bell@skydio.id";
const maxReply=MAIL_LIMITS.rawMessageBytes+256*1024;
const fail=(status,message)=>{throw new AuthServiceError(status,message);};

export function mailboxConfiguration(env=process.env) {
  return {address,configured:Boolean(readMailboxSecret(env).password),port:env.ERP_MAILBOX_SMTP_PORT==="587"?587:465};
}

export async function imapConnection(password,run,connect=tls.connect) {
  if(/[\r\n\0]/.test(password))fail(503,"Konfigurasi mailbox tidak valid.");
  const host="imap.hostinger.com";
  const socket=connect({host,port:993,servername:host,minVersion:"TLSv1.2"});
  const deadline=setTimeout(()=>socket.destroy(new Error("IMAP timeout")),30000);
  const parts=socket[Symbol.asyncIterator]();
  let pending=Buffer.alloc(0), received=0, sequence=0;
  async function more() {
    const {value,done}=await parts.next();
    if(done||(received+=value.byteLength)>maxReply)throw new Error("Invalid IMAP reply");
    pending=Buffer.concat([pending,value]);
  }
  async function line() {
    let end;
    while((end=pending.indexOf("\r\n"))<0)await more();
    const value=pending.subarray(0,end).toString();
    pending=pending.subarray(end+2);
    return value;
  }
  async function command(value,literalData) {
    if(/[\r\n\0]/.test(value))throw new Error("Invalid IMAP command");
    const tag="A"+String(++sequence).padStart(3,"0");
    if(literalData!==undefined&&!Buffer.isBuffer(literalData))throw new Error("Invalid IMAP literal");
    socket.write(tag+" "+value+(literalData?" {"+literalData.length+"}":"")+"\r\n");
    let literalSent=false;
    const lines=[],literals=[];
    for (;;) {
      const text=await line();
      if(text.startsWith("+")&&literalData&&!literalSent){socket.write(literalData);socket.write("\r\n");literalSent=true;continue;}
      if(text.startsWith(tag+" ")){
        if(!text.startsWith(tag+" OK "))throw new Error("IMAP command rejected");
        if(literalData&&!literalSent)throw new Error("IMAP literal was not accepted");
        return {lines,literals};
      }
      if(text.startsWith("* BYE"))throw new Error("Mailbox ended connection");
      lines.push(text);
      if(lines.length>2000)throw new Error("Too many IMAP response lines");
      const literal=text.match(/\{(\d+)\}$/);
      if(literal) {
        const count=Number(literal[1]);
        if(count>maxReply)throw new Error("IMAP literal too large");
        const buffers=[];
        let remaining=count;
        while(remaining>0){
          if(!pending.length)await more();
          const size=Math.min(remaining,pending.length);
          buffers.push(pending.subarray(0,size));pending=pending.subarray(size);remaining-=size;
        }
        const buffer=Buffer.concat(buffers,count);
        literals.push({context:text,value:buffer.toString("utf8"),buffer});
      }
    }
  }
  const quote=value=>'"'+value.replace(/["\\]/g,"\\$&")+'"';
  try {
    const greeting=await line();
    if(!greeting.startsWith("* OK"))throw new Error("Mailbox unavailable");
    await command("LOGIN "+quote(address)+" "+quote(password));
    await command("EXAMINE INBOX");
    return await run(command);
  } catch(error) {
    if(error.status)throw error;
    fail(502,"Inbox belum dapat dibuka. Periksa koneksi mailbox di server.");
  } finally {
    clearTimeout(deadline);
    socket.destroy();
  }
}

function headerMap(source) {
  const headers=new Map();
  for(const row of source.replace(/\r?\n[ \t]+/g," ").split(/\r?\n/)){
    const divider=row.indexOf(":");
    if(divider>0)headers.set(row.slice(0,divider).toLowerCase(),row.slice(divider+1).trim());
  }
  return headers;
}

function mailText(value="") {
  return value.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,(original,charset,method,encoded)=>{
    try {
      const text=method.toLowerCase()==="b"?Buffer.from(encoded,"base64"):
        Buffer.from(encoded.replace(/_/g," ").replace(/=([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16))),"latin1");
      return new TextDecoder(charset).decode(text);
    } catch {return original;}
  });
}

export function mailbox(session,{env=process.env,readImap=imapConnection,createTransport=nodemailer.createTransport}={}) {
  if(session.user.accountType!=="super_admin")fail(403,"Email hanya tersedia untuk superuser.");
  const {configured,port}=mailboxConfiguration(env);
  const password=readMailboxSecret(env).password;
  function requireMailbox(){if(!configured)fail(503,"Mailbox belum dikonfigurasi di server.");}

  function validateLocation(id,folder="inbox") {
    if(typeof id!=="string"||!/^[1-9]\d{0,9}$/.test(id)||!["inbox","sent"].includes(folder))fail(400,"Pesan tidak valid.");
  }
  async function selectFolder(command,folder) {
    if(!["inbox","sent"].includes(folder))fail(400,"Folder tidak valid.");
    if(folder==="sent") {
      const name=sentFolder(await command('LIST "" "*"'));
      if(!name)fail(404,"Folder email terkirim belum tersedia di mailbox.");
      await command("EXAMINE "+quoteImap(name));
    }
  }

  async function inbox(folder="inbox") {
    requireMailbox();
    if(!["inbox","sent"].includes(folder))fail(400,"Folder tidak valid.");
    return readImap(password,async command=>{
      await selectFolder(command,folder);
      const search=await command("UID SEARCH ALL");
      const ids=search.lines.find(line=>line.startsWith("* SEARCH"))?.slice(8).trim().split(/\s+/)
        .filter(value=>/^[1-9]\d{0,9}$/.test(value)).sort((a,b)=>Number(b)-Number(a)).slice(0,20)||[];
      if(!ids.length)return [];
      const result=await command("UID FETCH "+ids.join(",")+" (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])");
      return result.literals.flatMap(({context,value})=>{
        const id=context.match(/\bUID ([1-9]\d{0,9})\b/)?.[1];
        if(!id||!ids.includes(id))return [];
        const h=headerMap(value);
        return [{id,from:mailText(h.get("from")),subject:mailText(h.get("subject"))||"(Tanpa subjek)",date:h.get("date")||""}];
      }).sort((a,b)=>Number(b.id)-Number(a.id));
    });
  }

  async function parsedMessage(id,folder="inbox") {
    requireMailbox();
    validateLocation(id,folder);
    let expectedSize=0;
    const result=await readImap(password,async command=>{
      await selectFolder(command,folder);
      const info=await command("UID FETCH "+id+" (UID RFC822.SIZE)");
      const size=info.lines.map(line=>line.match(/\bRFC822.SIZE (\d+)/)?.[1]).find(Boolean);
      if(!size)fail(404,"Pesan tidak ditemukan.");
      expectedSize=Number(size);
      if(Number(size)>MAIL_LIMITS.rawMessageBytes)fail(413,"Pesan melebihi batas baca 20 MB. Buka pesan melalui webmail.");
      return command("UID FETCH "+id+" (UID BODY.PEEK[]<0."+(MAIL_LIMITS.rawMessageBytes+1)+">)");
    });
    const literal=result.literals.find(item=>/BODY\[\](?:<0>)?/i.test(item.context));
    if(!literal)fail(404,"Pesan tidak ditemukan.");
    const raw=literal.buffer||Buffer.from(literal.value,"utf8");
    if(raw.length>MAIL_LIMITS.rawMessageBytes)fail(413,"Pesan melebihi batas baca 20 MB. Buka pesan melalui webmail.");
    if(raw.length!==expectedSize)fail(502,"Pesan belum diterima lengkap. Silakan coba lagi.");
    const parsed=await parseMail(raw);
    const attachments=(parsed.attachments||[]).map((file,index)=>({
      id:index+"-"+createHash("sha256").update(file.content).digest("hex").slice(0,16),
      filename:safeAttachmentName(file.filename||"lampiran-"+(index+1)),size:file.content.length,
      contentType:file.contentType,content:file.content,downloadable:file.content.length<=MAIL_LIMITS.downloadBytes
    }));
    const fromAddress=parsed.from?.value?.[0]?.address||"";
    const replyAddress=fromAddress.toLowerCase()===address.toLowerCase()?parsed.to?.value?.find(item=>item.address?.toLowerCase()!==address.toLowerCase())?.address:parsed.replyTo?.value?.[0]?.address||fromAddress;
    return {id,folder,subject:parsed.subject||"(Tanpa subjek)",from:parsed.from?.text||"",to:parsed.to?.text||"",replyAddress:replyAddress||"",date:Number.isFinite(parsed.date?.getTime())?parsed.date.toISOString():"",
      messageId:messageIds(parsed.messageId)[0]||"",references:messageIds(parsed.references),inReplyTo:messageIds(parsed.inReplyTo),text:parsed.text||"",partial:false,attachments};
  }

  async function parseMail(raw) {
    try {return await simpleParser(raw,{skipHtmlToText:false,maxHtmlLengthToParse:1024*1024,skipTextToHtml:true,skipImageLinks:true});}
    catch {return simpleParser(raw,{skipHtmlToText:true,skipTextToHtml:true,skipImageLinks:true});}
  }

  async function history(root) {
    const known=new Set([root.messageId,...root.references,...root.inReplyTo].filter(Boolean));
    if(!known.size)return {conversation:[],historyNotice:"Pesan ini tidak memiliki penanda percakapan; riwayat otomatis belum dapat dihubungkan."};
    return readImap(password,async command=>{
      const sent=sentFolder(await command('LIST "" "*"'));
      const folders=[{id:"inbox",name:"INBOX"},...(sent?[{id:"sent",name:sent}]:[])];
      const found=new Map();
      let incomplete=false,bytes=0;
      for(let round=0;round<THREAD_LIMITS.rounds;round++) {
        const before=known.size;
        for(const folder of folders) {
          await command("EXAMINE "+quoteImap(folder.name));
          const result=await command("UID SEARCH "+threadSearch(known));
          const all=searchUids(result,21);if(all.length>20)incomplete=true;
          const ids=all.slice(0,20).filter(id=>!(id===root.id&&folder.id===root.folder)&&!found.has(folder.id+":"+id));
          if(!ids.length)continue;
          const headers=await command("UID FETCH "+ids.join(",")+" (UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID IN-REPLY-TO REFERENCES)])");
          const candidates=[];
          for(const literal of headers.literals||[]) {
            const id=literal.context.match(/\bUID ([1-9]\d{0,9})\b/)?.[1];if(!id||!ids.includes(id))continue;
            const h=headerMap(literal.value);
            const item={id,folder:folder.id,messageId:messageIds(h.get("message-id"))[0]||"",references:messageIds(h.get("references")),inReplyTo:messageIds(h.get("in-reply-to")),from:mailText(h.get("from")),to:mailText(h.get("to")),subject:mailText(h.get("subject")),date:h.get("date")||"",size:Number(literal.context.match(/\bRFC822.SIZE (\d+)/)?.[1]||0)};
            candidates.push(item);
          }
          // Resolve the header graph before parsing bodies; subject alone never links messages.
          for(let pass=0;pass<candidates.length;pass++)for(const item of candidates) {
            if(!relatedMessage(item,known)||found.has(item.folder+":"+item.id))continue;
            if(found.size>=THREAD_LIMITS.messages-1){incomplete=true;continue;}
            found.set(item.folder+":"+item.id,item);
            for(const id of [item.messageId,...item.references,...item.inReplyTo])if(id&&known.size<THREAD_LIMITS.ids)known.add(id);
          }
        }
        if(known.size===before)break;
        if(round===THREAD_LIMITS.rounds-1)incomplete=true;
      }
      const conversation=[];
      const seen=new Set(root.messageId?[root.messageId]:[]);
      for(const folder of folders) {
        await command("EXAMINE "+quoteImap(folder.name));
        for(const item of found.values()) {
          if(item.folder!==folder.id||item.messageId&&seen.has(item.messageId))continue;
          if(item.messageId)seen.add(item.messageId);
          const cap=Math.min(THREAD_LIMITS.previewBytes,THREAD_LIMITS.totalBytes-bytes);
          let text="",partial=true;
          if(cap>0) {
            const response=await command("UID FETCH "+item.id+" (UID BODY.PEEK[]<0."+cap+">)");
            const literal=response.literals?.find(part=>/BODY\[\]/i.test(part.context));
            if(literal){const raw=literal.buffer||Buffer.from(literal.value);bytes+=raw.length;const parsed=await parseMail(raw);text=parsed.text||"";partial=!item.size||raw.length<item.size;}
          }
          conversation.push({...item,text,partial});
        }
      }
      conversation.sort((a,b)=>(Date.parse(a.date)||0)-(Date.parse(b.date)||0));
      return {conversation,historyNotice:incomplete?"Riwayat dibatasi hingga 12 pesan terkait. Buka pesan lengkap bila diperlukan.":!sent?"Folder terkirim belum ditemukan; riwayat hanya mencakup Inbox.":""};
    });
  }

  async function message(id,folder="inbox") {
    const parsed=await parsedMessage(id,folder);
    const result={...parsed,attachments:parsed.attachments.map(({content,...metadata})=>metadata)};
    try {return {...result,...await history(result)};}
    catch {return {...result,conversation:[],historyNotice:"Riwayat belum dapat dimuat. Muat ulang pesan untuk mencoba lagi."};}
  }

  async function attachment(id,attachmentId,folder="inbox") {
    if(typeof attachmentId!=="string"||!/^\d{1,5}-[a-f0-9]{16}$/.test(attachmentId))fail(400,"Lampiran tidak valid.");
    const parsed=await parsedMessage(id,folder);
    const file=parsed.attachments.find(item=>item.id===attachmentId);
    if(!file)fail(404,"Lampiran tidak ditemukan.");
    if(!file.downloadable)fail(413,"Lampiran melebihi batas unduhan 10 MB. Buka melalui webmail.");
    return file;
  }

  async function saveSent(outgoing) {
    const composer=nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows",disableFileAccess:true,disableUrlAccess:true});
    let raw;
    try {raw=(await composer.sendMail(outgoing)).message;} finally {composer.close();}
    return readImap(password,async command=>{
      const name=sentFolder(await command('LIST "" "*"'));
      if(!name)throw new Error("Sent folder unavailable");
      await command("EXAMINE "+quoteImap(name));
      const exists=searchUids(await command("UID SEARCH HEADER Message-ID "+quoteImap(outgoing.messageId)));
      if(!exists.length)await command("APPEND "+quoteImap(name)+" (\\Seen)",raw);
    });
  }

  async function send({to,subject,text,attachments=[],replyTo=null}) {
    requireMailbox();
    if(!validRecipient(to)||typeof subject!=="string"||!subject.trim()||subject.length>180||/[\r\n]/.test(subject)||
      typeof text!=="string"||!text.trim()||text.length>12000)fail(400,"Periksa penerima, subjek, dan isi email.");
    if(!Array.isArray(attachments)||attachments.some(file=>!file||!Buffer.isBuffer(file.content)))fail(400,"Lampiran tidak valid.");
    const metadata=validateAttachmentMetadata(attachments.map(file=>({filename:file.filename,size:file.content.length})));
    const files=attachments.map((file,index)=>({filename:metadata[index].filename,contentType:metadata[index].contentType,content:file.content,contentDisposition:"attachment"}));
    let parent=null;
    if(replyTo!==null) {
      if(!replyTo||typeof replyTo!=="object")fail(400,"Konteks balasan tidak valid.");
      validateLocation(replyTo.id,replyTo.folder);
      parent=await parsedMessage(replyTo.id,replyTo.folder);
    }
    const outgoing={from:address,to,subject:subject.trim(),text,attachments:files,messageId:"<"+randomUUID()+"@skydio.id>",date:new Date(),
      ...(parent?.messageId?{inReplyTo:parent.messageId,references:[...new Set([...parent.references,...parent.inReplyTo,parent.messageId])].slice(-THREAD_LIMITS.ids)}:{})};
    const transport=createTransport({host:"smtp.hostinger.com",port,secure:port===465,requireTLS:true,
      auth:{user:address,pass:password},connectionTimeout:10000,socketTimeout:20000,
      disableFileAccess:true,disableUrlAccess:true});
    try {
      const result=await transport.sendMail(outgoing);
      if(!result.accepted?.length)fail(502,"SMTP belum menerima email.");
      try {await saveSent(outgoing);return {sent:true,historySaved:true,messageId:outgoing.messageId};}
      catch {return {sent:true,historySaved:false,messageId:outgoing.messageId,warning:"Email sudah diterima SMTP, tetapi salinan riwayat belum dapat disimpan. Jangan kirim ulang; periksa folder terkirim melalui webmail."};}
    } catch {
      fail(502,"Status pengiriman belum dapat dipastikan. Periksa mailbox sebelum mengirim ulang.");
    } finally {transport.close();}
  }
  return {configured,inbox,message,attachment,send};
}
