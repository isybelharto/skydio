import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { operationsReport } from "./lib/erp/operations-report.mjs";
import { marketingWorkspace } from "./lib/erp/marketing-workspace.mjs";
import { mailbox } from "./lib/erp/mailbox.mjs";

const userId=randomUUID();
const session={user:{id:userId,accountType:"super_admin"},token:"synthetic"};
const denied=()=>Object.assign(new Error("Denied"),{status:403});
const duplicate=()=>Object.assign(new Error("Duplicate"),{status:409});

test("Operations prevents duplicate daily check-ins and validates and downloads scoped MoM files",async()=>{
  let checkin, file, mayEdit=true;
  const auth={async authorize(_,module,scope,edit) {
    assert.equal(module,"operations");
    if(scope!=="film"||edit&&!mayEdit)throw denied();
  }};
  const client={async request(endpoint,{method,body,token}) {
    assert.equal(token,"synthetic");
    if(endpoint.includes("check_ins")){
      if(method==="POST"){
        if(checkin)throw duplicate();
        checkin={...body,id:randomUUID(),actor_id:userId};
      }
      return checkin?[checkin]:[];
    }
    if(method==="POST"){
      if(file)throw duplicate();
      file=body;
      const {file_data,...row}=file;
      return [row];
    }
    return file?[file]:[];
  }};
  const operations=operationsReport({auth,client},session);
  assert.equal((await operations.checkIns("film")).checkedIn,false);
  assert.deepEqual(await operations.checkIn("film"),await operations.checkIn("film"));
  const form=new FormData();
  form.set("id",randomUUID());form.set("meeting_type","internal");form.set("meeting_date","2026-12-01");
  form.set("summary","Diskusi");form.set("file",new Blob(["notes"]),"rapat.txt");
  mayEdit=false;
  await assert.rejects(operations.addMeeting("film",form),{status:403});
  mayEdit=true;
  form.set("meeting_date","2026-02-30");
  await assert.rejects(operations.addMeeting("film",form),{status:400});
  form.set("meeting_date","2026-02-28");
  const saved=await operations.addMeeting("film",form);
  assert.deepEqual(await operations.addMeeting("film",form),saved);
  assert.equal(saved.file_data,undefined);
  assert.equal((await operations.download(saved.id)).bytes.toString(),"notes");
  await assert.rejects(operations.meetings("other"),{status:403});
});

test("Marketing saves directory records and streams content under its reserved project",async()=>{
  const auth={async authorize(_,module,scope) {
    assert.equal(module,"marketing");
    if(scope!=="film")throw denied();
  }};
  let asset, uploaded;
  const client={async request(endpoint,opts) {
    assert.equal(opts.token,"synthetic");
    if(endpoint.includes("directory"))return [opts.body];
    if(endpoint.startsWith("/storage")){
      if(opts.method==="POST") {
        uploaded=await new Response(opts.stream).text();
        return {Key:asset.id};
      }
      return new Response(uploaded);
    }
    if(opts.method==="POST")asset={...opts.body,ready:false};
    if(opts.method==="PATCH")asset={...asset,ready:true};
    return asset?[asset]:[];
  }};
  const marketing=marketingWorkspace({auth,client},session);
  const contact={id:randomUUID(),name:"Editor",email:"editor@example.test",status:"Aktif"};
  await assert.rejects(marketing.saveDirectory("other","contact",contact),{status:403});
  assert.equal((await marketing.saveDirectory("film","contact",contact)).kind,"contact");
  assert.equal((await marketing.saveDirectory("film","customer",contact)).kind,"customer");
  const ip={id:randomUUID(),kind:"ip",title:"Aset IP",file_name:"panduan.pdf",file_size:4};
  await assert.rejects(marketing.reserve("film",ip),{status:400});
  await assert.rejects(marketing.reserve("film",{...ip,ip_name:"IP lain"}),{status:400});
  assert.equal((await marketing.reserve("film",{...ip,ip_name:"Layar Rasa"})).ip_name,"Layar Rasa");
  const video={id:randomUUID(),kind:"video",title:"Trailer",file_name:"trailer.mp4",file_size:4};
  await assert.rejects(marketing.reserve("film",{...video,file_name:"trailer.html"}),{status:400});
  const metadata=await marketing.reserve("film",{...video,ip_name:"MOI"});
  assert.equal(metadata.ip_name,null);
  assert.equal(metadata.ready,false);
  const request=new Request("http://localhost",{method:"POST",body:"test",headers:{"content-length":"4"}});
  assert.equal((await marketing.upload(video.id,request)).ready,true);
  assert.equal(await (await marketing.download(video.id)).response.text(),"test");
});

test("Email is superuser-only and IMAP reads and SMTP sends via injected transports",async()=>{
  assert.throws(()=>mailbox({user:{accountType:"employee"}}),{status:403});
  await assert.rejects(mailbox(session,{env:{}}).inbox(),{status:503});
  const commands=[];
  let smtp;
  const service=mailbox(session,{env:{ERP_MAILBOX_PASSWORD:"synthetic",ERP_MAILBOX_SMTP_PORT:"587"},
    readImap:(_,run)=>run(async command=>{
      commands.push(command);
      if(command==="UID SEARCH ALL")return {lines:["* SEARCH 4"]};
      return {literals:[{context:"* 1 FETCH (UID 4 BODY[HEADER.FIELDS",
        value:"Subject: Test\r\nFrom: Sender\r\nContent-Type: text/plain\r\n"},{context:" BODY[TEXT]",value:"Message"}]};
    }),
    createTransport:opts=>{smtp=opts;return {sendMail:async mail=>{
      assert.equal(mail.from,"bell@skydio.id");assert.equal(mail.to,"example@example.test");return {accepted:[mail.to]};
    },close(){}};}
  });
  assert.equal((await service.inbox())[0].subject,"Test");
  assert.equal((await service.message("4")).text,"Message");
  await assert.rejects(service.message("4,5"),{status:400});
  assert.ok(commands.every(command=>!command.includes("STORE")));
  assert.deepEqual(await service.send({to:"example@example.test",subject:"Test",text:"Message"}),{sent:true});
  assert.equal(smtp.secure,false);
  assert.equal(smtp.requireTLS,true);
});
