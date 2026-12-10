"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProjectDirectory, ProjectRoom } from "./ProjectRoom";
import ModuleHeader from "./ModuleHeader";
import ProjectAccessPanel from "./ProjectAccessPanel";
import TeamWorkspace from "../TeamWorkspace";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Textarea } from "../ui/textarea";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";

async function request(url,body) {
  const result=await fetch(url,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
  const value=await result.json();
  if(!result.ok)throw Error(value.error||"Permintaan gagal.");
  return value;
}
const write=body=>request("/api/erp-work",body);


export default function WorkPanel({area,project="",initialTab,assetGroup}) {
  const [data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const url="/api/erp-work?area="+area+"&project="+encodeURIComponent(project);
  const reload=useCallback(async()=>setData(await request(url)),[url]);
  useEffect(()=>{let live=true;request(url).then(v=>{if(live)setData(v)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[url]);
  async function perform(body,form){
    setBusy(true);setError("");
    try{await write(body);await reload();form?.reset()}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  function submit(action,e){
    e.preventDefault();const form=e.currentTarget,fields=Object.fromEntries(new FormData(form));
    perform({action,project,...fields,...(action==="grant"?{edit:fields.edit==="on"}:{})},form);
  }
  if(!data)return <p role="status">{error||"Memuat data…"}</p>;
  if(area!=="project")return <div className="erp-work">{area==="hr"&&<ModuleHeader title="Human Resources" description="Direktori personel, job desk, dan durasi kontrak." metrics={[
    ["Personel",data.team.length],["Job desk terisi",new Set(data.team.map(member=>member.job).filter(Boolean)).size]
  ]}/>}<TeamWorkspace data={data} manageAccounts={area==="accounts"} allowPasswordReset={area==="accounts"} reload={reload}
    api={(_,fields)=>write({...fields,action:"personnel"})}
    account={{team:(command,fields)=>write({...fields,action:"account",command})}}/></div>;
  if(!project)return <ProjectDirectory data={data} saveRecord={write} reload={reload}/>;
  const memberName=id=>data.team.find(m=>m.id===id)?.name||"—";
  const members=data.team.map(m=><option key={m.id} value={m.id}>{m.name}</option>);
  const projectMembers = new Set([...data.tasks,...data.grants].map(row=>row.member_id));
  return <ProjectRoom project={project} data={data} initialTab={initialTab} assetGroup={assetGroup} members={data.team.filter(member=>projectMembers.has(member.id))} refreshProject={reload} saveTarget={async fields=>{
    await write({action:"production-weekly-target",project,...fields});
    await reload();
  }}>
    {error&&<p role="alert">{error}</p>}
    {data.ceo&&<TeamWorkspace data={{...data,team:data.team.filter(member=>projectMembers.has(member.id))}}
      manageAccounts projectTasks={data.tasks} account={{team:(command,fields)=>write({...fields,action:"account",command,project})}}/>}
      <section><h2>{data.ceo||data.projectManager?"Tim dan tugas proyek":"Tugas saya"}</h2>
        {data.tasks.length?<Table><TableHeader><TableRow>{["Tanggung jawab","Job",...(data.ceo?["Personel"]:[]),"Tenggat","Progres"].map(s=><TableHead key={s}>{s}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{data.tasks.map(t=><TableRow key={t.id}><TableCell>{t.responsibility}</TableCell><TableCell>{t.job}</TableCell>{data.ceo&&<TableCell>{memberName(t.member_id)}</TableCell>}<TableCell>{t.due_date}</TableCell>
            <TableCell>{t.canEdit?<form key={t.progress} onSubmit={e=>{e.preventDefault();perform({action:"progress",project,id:t.id,previous:t.progress,progress:Number(new FormData(e.currentTarget).get("progress"))})}}>
              <Input aria-label={"Progres "+t.responsibility+" (%)"} name="progress" type="number" min="0" max="100" required defaultValue={t.progress}/>
              <Button size="sm" disabled={busy}>Simpan %</Button></form>:t.progress+"%"}</TableCell></TableRow>)}</TableBody></Table>:<p>Belum ada tugas.</p>}
      </section>
      {data.ceo&&<><section className="project-team-section"><h2>Tambah penugasan</h2>
        {!members.length?<Link href="/hr">Tambahkan personel di HR</Link>:<form className="project-team-form" onSubmit={e=>submit("assign",e)}>
          <label>Personel<NativeSelect name="member" required defaultValue=""><option value="">Pilih personel</option>{members}</NativeSelect></label>
          <label>Job proyek<NativeSelect name="job" required defaultValue="">
            <option value="" disabled>{data.jobDesks.length ? "Pilih Job desk" : "Belum ada Job desk"}</option>
            {data.jobDesks.map(({id,name})=><option key={id}>{name}</option>)}
          </NativeSelect></label>
          <label>Tenggat<Input name="due" type="date" required/></label>
          <label className="project-team-wide">Tanggung jawab<Textarea name="responsibility" rows={3} maxLength={2000} required/></label>
          <div className="project-team-actions"><Button disabled={busy}>Simpan penugasan</Button></div></form>}
      </section>
      <ProjectAccessPanel grants={data.grants} team={data.team} busy={busy}
        onSubmit={event=>submit("grant",event)} onRevoke={id=>perform({action:"revoke",id,project})}/>
      </>}
  </ProjectRoom>;
}
