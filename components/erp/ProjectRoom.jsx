"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Check, Pencil, Plus, Search, Trash2 } from "lucide-react";
import ProjectRecordEditor from "../ProjectRecordEditor";
import ProjectProductionDashboard from "./ProjectProductionDashboard";
import ProjectDashboardStats from "./ProjectDashboardStats";
import ProjectStudioPanel from "./ProjectStudioPanel";
import ProjectFiles from "./ProjectFiles";
import ProjectSceneTable from "./ProjectSceneTable";
import ProjectGantt from "./ProjectGantt";
import { ProjectBreadcrumbContext } from "./ErpShell";
import { Button } from "../ui/button";
import { projectSections } from "../../lib/erp/project-sections.mjs";
import { filmServices, schema } from "../../lib/pm-production";
import { studioTabs } from "../../lib/erp/studio-workspace.mjs";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../ui/alert-dialog";


function dateLabel(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  return new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value));
}

export function Rows({ headers, rows, empty }) {
  if (!rows.length) return <p className="project-empty">{empty}</p>;
  return <Table><TableHeader><TableRow>{headers.map(header=><TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map(({key,cells})=><TableRow key={key}>{cells.map((value,index)=><TableCell key={index}>{value ?? "—"}</TableCell>)}</TableRow>)}</TableBody></Table>;
}

const projectFields=schema.Proyek.fields.filter(([label])=>label!=="Status");
const clientFields=schema.Direktori.fields.slice(0,3);
const formats=projectFields.find(([label])=>label==="Format")[1];
const projectAmount = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const projectColumns = ["Klien","Model bisnis","PIC","Brief","Kategori film","Jenis film","Format","Target unit","Menit per unit","Nilai kontrak (Rp)","Mulai","Tenggat","Status"];

export function ProjectDirectory({ data, saveRecord, reload }) {
  const [query,setQuery]=useState("");
  const [editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [confirmation,setConfirmation]=useState(null),[feedback,setFeedback]=useState("");
  const trigger=useRef(null), router=useRouter();
  const listHeading=useRef(null);
  const openingDialog=useRef(false);
  const removing=confirmation?.action==="project-delete";
  function open(action,event) {
    trigger.current=event.currentTarget;
    setError("");
    setEditor({action,id:crypto.randomUUID(),fields:action==="project-create"?{Format:formats[0],"Menit per unit":30}:{}});
  }
  function edit(project) {
    openingDialog.current=true;
    setError("");
    setFeedback("");
    setEditor({action:"project-update",id:project.id,revision:data.studioRevision,fields:{
      Nama:project.name,Klien:project.clientId,"Model bisnis":project.model,PIC:project.pic,Brief:project.brief,
      "Kategori film":project.category,"Jenis film":project.service,Format:project.format,
      "Target unit":project.units,"Menit per unit":project.minutes,"Nilai kontrak":project.value,Mulai:project.start,Tenggat:project.end
    }});
  }
  function confirm(action,project) {
    openingDialog.current=true;
    setError("");
    setFeedback("");
    setConfirmation({action,project,revision:data.studioRevision});
  }
  async function submitConfirmation() {
    setBusy(true);
    setError("");
    try {
      await saveRecord({action:confirmation.action,id:confirmation.project.id,revision:confirmation.revision});
      await reload();
      setFeedback(removing?"Proyek dihapus dari daftar.":"Proyek disetujui dan berstatus Aktif.");
      setConfirmation(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  function update(label,value) {
    setEditor(current=>{
      const fields={...current.fields,[label]:value};
      if(label==="Kategori film")fields["Jenis film"]="";
      if(label==="Format" && fields["Menit per unit"]===(current.fields.Format===formats[0]?30:2)) {
        fields["Menit per unit"]=value===formats[0]?30:2;
      }
      return {...current,fields};
    });
  }
  function choices(label,type) {
    const values=Array.isArray(type)?type:type==="film"?filmServices[editor.fields["Kategori film"]]||[]:null;
    const entries=label==="Klien"?data.clients.map(row=>[row.id,row.name]):
      label==="PIC"?data.team.map(row=>[row.id,row.name]):values?.map(value=>[value,value]);
    const current=editor.fields[label];
    if(entries && current && !entries.some(([value])=>value===current)){
      const original=data.projects.find(project=>project.id===editor.id);
      entries.unshift([current,label==="Klien"?original?.client || current:current]);
    }
    return entries;
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);setError("");
    try{
      const saved=await saveRecord(editor);
      if(editor.action!=="project-create")await reload();
      if(editor.action==="project-update")setFeedback("Perubahan proyek disimpan.");
      setEditor(null);
      if(editor.action==="project-create")router.push("/project?project="+encodeURIComponent(saved.id)+"&tab=asset");
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const visible=data.projects.filter(project=>[project.name,project.client,project.service].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const people = new Map(data.team.map(member => [member.id, member.name]));
  const openTasks=new Map();
  for(const task of data.tasks) {
    if(task.progress<100) openTasks.set(task.project_id,(openTasks.get(task.project_id)||0)+1);
  }
  return <div className="erp-work project-work">
    <header className="project-masthead">
      <div><h1>{data.ceo?"Project":"Proyek saya"}</h1><p>Buka ruang kerja produksi dan pantau tugas setiap proyek.</p></div>
      <dl><div><dt>Proyek</dt><dd>{data.projects.length}</dd></div><div><dt>Tugas terbuka</dt><dd>{data.tasks.filter(t=>t.progress<100).length}</dd></div></dl>
    </header>
    <section>
      <div className="project-toolbar"><h2 ref={listHeading} tabIndex={-1}>Daftar proyek</h2>
        <label className="project-search"><Search size={15} aria-hidden="true"/><Input type="search" aria-label="Cari proyek atau klien" placeholder="Cari proyek atau klien…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {data.ceo&&<div className="project-actions">
          <Button variant="outline" onClick={event=>open("client-create",event)}>Tambah Klien</Button>
          <Button onClick={event=>open("project-create",event)} disabled={!data.clients.length}><Plus size={15}/> Buat Proyek</Button>
        </div>}
      </div>
      {data.ceo&&!data.clients.length&&<p className="module-note">Tambahkan klien terlebih dahulu untuk membuat proyek.</p>}
      {feedback&&<p role="status" className="module-note">{feedback}</p>}
      <Rows headers={["Nama proyek",...(data.ceo?["Aksi",...projectColumns]:[]),"Tugas terbuka"]}
        empty={query.trim()?"Tidak ada proyek yang cocok dengan pencarian.":"Belum ada proyek yang dapat ditampilkan."}
        rows={visible.map(project=>({key:project.id,cells:[
          <div><Link href={"/project?project="+encodeURIComponent(project.id)}>{project.name}<ArrowUpRight size={14} aria-hidden="true"/></Link>
          {!data.ceo&&project.format&&<small>{project.format}</small>}</div>,
          ...(data.ceo?[
            <div className="flex items-center gap-1">
              <Button type="button" size="icon-sm" variant="ghost" aria-label={"Edit proyek "+project.name} title="Edit proyek"
                onClick={event=>{trigger.current=event.currentTarget;edit(project);}}><Pencil aria-hidden="true"/></Button>
              {project.canApprove&&<Button type="button" size="icon-sm" variant="ghost" aria-label={"Setujui proyek "+project.name} title="Setujui proyek"
                onClick={event=>{trigger.current=event.currentTarget;confirm("project-approve",project);}}><Check aria-hidden="true"/></Button>}
              <Button type="button" size="icon-sm" variant="ghost" aria-label={"Hapus proyek "+project.name} title="Hapus proyek"
                className="text-destructive hover:text-destructive" onClick={event=>{trigger.current=event.currentTarget;confirm("project-delete",project);}}><Trash2 aria-hidden="true"/></Button>
            </div>,
            project.client, project.model || null, people.get(project.pic),
            project.brief ? <span className="project-directory-brief">{project.brief}</span> : null,
            project.category, project.service, project.format, project.units, project.minutes,
            Number.isFinite(project.value) ? projectAmount.format(project.value) : null,
            dateLabel(project.start), dateLabel(project.end),
            project.status?<Badge variant="secondary">{project.status}</Badge>:null
          ]:[]),openTasks.get(project.id)||0
        ]}))}/>
    </section>
    {editor&&<ProjectRecordEditor tab={editor.action==="client-create"?"Klien":"Proyek"}
      title={editor.action==="project-update"?"Edit Proyek":editor.action==="project-create"?"Buat Proyek":"Tambah Klien"}
      fields={editor.action==="client-create"?clientFields:projectFields}
      requiredFields={editor.action==="project-create"?["Klien","Kategori film","Jenis film","Format","Target unit","Menit per unit"]:[]}
      draft={editor.fields} update={update} options={choices} busy={busy} error={error} save={save}
      close={()=>setEditor(null)} restoreFocus={trigger.current}/>}
    {confirmation&&<AlertDialog open onOpenChange={open=>{if(!open&&!busy)setConfirmation(null);}}>
      <AlertDialogContent onCloseAutoFocus={event=>{
        event.preventDefault();
        (trigger.current?.isConnected?trigger.current:listHeading.current)?.focus();
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{removing?"Hapus proyek?":"Setujui proyek?"}</AlertDialogTitle>
          <AlertDialogDescription>{removing
            ? `“${confirmation.project.name}” akan hilang dari daftar dan akses tim ditutup. Riwayat proyek disimpan.`
            : `“${confirmation.project.name}” akan berubah dari Draft menjadi Aktif.`}</AlertDialogDescription>
        </AlertDialogHeader>
        {error&&<p role="alert" className="text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
          <Button type="button" variant={removing?"destructive":"default"} disabled={busy} onClick={submitConfirmation}>
            {busy?"Menyimpan…":removing?"Hapus proyek":"Setujui proyek"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </div>;
}

export function ProjectRoom({ project, data, initialTab, assetGroup, members=[], refreshProject, saveTarget, children }) {
  const [mobileTabs,setMobileTabs]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 767px)");
    const update=()=>setMobileTabs(media.matches);
    update();
    media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  const info=data.projects.find(row=>row.id===project);
  const name=info?.name || "Tugas proyek";
  const setProjectName=useContext(ProjectBreadcrumbContext);
  useLayoutEffect(()=>{
    setProjectName?.(name);
    return ()=>setProjectName?.("");
  },[name,setProjectName]);
  const overview=data.overview;
  const tasksTab=overview?"Tim & Akses":data.projectManager?"Tugas tim":"Tugas saya";
  const nonStudioSections=projectSections.filter(section=>!studioTabs.includes(section));
  const panels=overview?["Dashboard",...studioTabs,...nonStudioSections,tasksTab,"Dokumen"]:
    (data.projectManager||data.projectReader)?["Dashboard",...studioTabs,"Timeline",tasksTab,"Dokumen"]:[tasksTab];
  const [activePanel,setActivePanel]=useState(()=>panels.includes(initialTab)?initialTab:panels[0]);
  function changePanel(value) {
    setActivePanel(value);
    const slug={"Dashboard":"overview",Asset:"asset",Episode:"episode",Storyline:"storyline",
      "Video Generated":"generated","1 Minuted Final":"final","Tim & Akses":"team",
      "Scene":"scene","Keyframe":"keyframe","Progress & QC":"progress",Timeline:"timeline",
      "Serah terima":"handover","Dokumen":"documents","Tugas tim":"tasks","Tugas saya":"mytasks"}[value];
    if(!slug||typeof window==="undefined")return;
    const url=new URL(window.location.href);
    url.searchParams.set("tab",slug);
    window.history.replaceState(window.history.state,"",url);
  }
  return <div className="erp-work project-work">
    <h1 className="sr-only">{name}</h1>
    <Tabs className="project-room-tabs" orientation={mobileTabs?"horizontal":"vertical"} value={activePanel} onValueChange={changePanel}>
      <TabsList className="project-tabs" aria-label="Bagian proyek">{panels.map(panel=><TabsTrigger key={panel} value={panel}>{panel}</TabsTrigger>)}</TabsList>
      <TabsContent value={tasksTab} className="project-panel">{children}</TabsContent>
      {(overview||data.projectManager||data.projectReader)&&<TabsContent value="Dashboard" className="project-panel">
        <ProjectDashboardStats project={project} members={members} refreshProject={refreshProject}/>
        <ProjectProductionDashboard project={project} dashboard={data.dashboard} saveTarget={data.ceo?saveTarget:undefined}/>
        {overview&&<section><div className="project-toolbar"><h2>Informasi proyek</h2>
            <Link href={"/finance?project="+encodeURIComponent(project)}>Buka Finance <ArrowUpRight size={14}/></Link></div>
            <dl className="project-facts">{[["Klien",info?.client],["Jenis film",info?.service],["Status",info?.status],["Mulai",dateLabel(info?.start)],["Tenggat",dateLabel(info?.end)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||"—"}</dd></div>)}</dl>
            {info?.brief && <><h3>Brief</h3><p className="project-brief">{info.brief}</p></>}
          </section>}
      </TabsContent>}
      {(overview||data.projectManager||data.projectReader)&&studioTabs.map(kind=><TabsContent key={kind} value={kind} className="project-panel">
        <ProjectStudioPanel project={project} kind={kind} assetGroup={assetGroup} members={members} refreshProject={refreshProject}/>
      </TabsContent>)}
      {overview && <>
        {nonStudioSections.map(section=><TabsContent key={section} value={section} className="project-panel">{section==="Timeline"?<ProjectGantt project={project} members={members} refreshProject={refreshProject}/>:<section>
          <h2>{section}</h2>
          {section==="Scene"?<ProjectSceneTable key={project} project={project}/>:<ProjectRegister overview={overview} section={section}/>}
        </section>}</TabsContent>)}
      </>}
      {!overview&&(data.projectManager||data.projectReader)&&<TabsContent value="Timeline" className="project-panel"><ProjectGantt project={project} members={members} refreshProject={refreshProject}/></TabsContent>}
      {(overview||data.projectManager||data.projectReader)&&<TabsContent value="Dokumen" className="project-panel">
        <ProjectFiles key={project} project={project} legacy={overview?.documents}/>
      </TabsContent>}
    </Tabs>
  </div>;
}

export function ProjectRegister({ overview, section }) {
  const rows=overview?.summaries?.[section]||[];
  const headers=section==="Storyline"?["Plot","Prompt","Video Generation"]:schema[section].cols;
  const cols=schema[section].cols;
  return <Rows headers={headers} empty={"Belum ada catatan "+section.toLowerCase()+" pada proyek ini."}
    rows={rows.map(row=>({key:row.id,cells:section==="Storyline"?[
      row.cells[cols.indexOf("Plot")],row.cells[cols.indexOf("Prompt")],null
    ]:row.cells}))}/>;
}
