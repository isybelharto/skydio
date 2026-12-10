"use client";

import { useRef, useState } from "react";
import { CalendarDays, Circle, CircleCheck, CircleDot, Ellipsis, Eye, GripVertical, Link2, Plus, UserRound } from "lucide-react";
import { dateToday, modules } from "@/lib/erp-model";
import { operationTaskKinds, operationTaskStatuses, operationTaskPriorities, taskNoteParts } from "@/lib/erp/operation-task.mjs";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Textarea } from "../ui/textarea";

const columns=[
  {icon:Circle,tone:"text-slate-500"},
  {icon:CircleDot,tone:"text-blue-700"},
  {icon:CircleCheck,tone:"text-emerald-700"}
];
const taskColumns=[columns[0],columns[1],{icon:Eye,tone:"text-violet-700"},columns[2]];
const taskTones={Epic:"border-l-violet-500 text-violet-700",Story:"border-l-blue-500 text-blue-700",Task:"border-l-emerald-500 text-emerald-700"};
const priorityTones={Low:"text-slate-600",Medium:"text-amber-700",High:"text-orange-700",Urgent:"text-red-700"};
const dateLabel=new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"UTC"});
const overdue=(item,today)=>!["Selesai","Done"].includes(item.status)&&item.due_date&&item.due_date<today;

function TaskLink({href,children}) {
  return <a href={href} target="_blank" rel="noopener noreferrer" draggable={false}
    className="min-w-0 break-all text-primary underline underline-offset-2">{children}</a>;
}

export default function OperationsBoard({items,projects,people=[],project,canCreate,initialKind,tasks=false}) {
  const {kinds,statuses}=tasks?{kinds:operationTaskKinds,statuses:operationTaskStatuses}:modules.operations;
  const actionPrefix=tasks?"operation-task-":"operation-";
  const noun=tasks?"tugas":"catatan";
  const [cards,setCards]=useState(items);
  const [kind,setKind]=useState(kinds.includes(initialKind)?initialKind:""),[query,setQuery]=useState("");
  const [priority,setPriority]=useState(""),[sort,setSort]=useState(""),[group,setGroup]=useState(false);
  const [editor,setEditor]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [dragging,setDragging]=useState(""),[dropTarget,setDropTarget]=useState("");
  const [notes,setNotes]=useState("");
  const saving=useRef(false),activeDrag=useRef(null);
  const focus=useRef(null);
  const today=dateToday();
  const names=new Map(projects.map(item=>[item.id,item.name]));
  const personnel=new Map(people.map(person=>[person.id,person.name]));
  const personName=item=>personnel.get(item.task_assignee_id)||item.party;
  const readOnly=Boolean(editor?.revision&&!editor.canEdit);
  const noteParts=tasks?taskNoteParts(notes):[];
  const noteLinks=noteParts.filter(part=>part.href);
  const visible=cards.filter(item=>(!kind||item.kind===kind)&&(!priority||item.task_priority===priority)&&
    [item.title,personName(item)].some(value=>value?.toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID"))));
  if(sort==="priority")visible.sort((a,b)=>operationTaskPriorities.indexOf(b.task_priority)-operationTaskPriorities.indexOf(a.task_priority));
  if(sort==="due")visible.sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"));
  if(sort==="title")visible.sort((a,b)=>a.title.localeCompare(b.title,"id"));

  function openEditor(item,status=statuses[0]) {
    focus.current=document.activeElement;
    setError("");setNotice("");
    setNotes(item?.notes??"");
    setEditor(item??{id:crypto.randomUUID(),kind:kind||(tasks?"Task":kinds[0]),status,project_id:project||""});
  }
  async function save(body,message,previous) {
    if(saving.current)return;
    saving.current=true;
    setPending(true);setError("");setNotice("");
    if(previous)setCards(current=>current.map(item=>item.id===previous.id?{...item,status:body.status}:item));
    try {
      const result=await fetch("/api/erp-work",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const card=await result.json();
      if(!result.ok)throw Error(card.error||"Catatan belum bisa disimpan.");
      setCards(current=>current.some(item=>item.id===card.id)
        ?current.map(item=>item.id===card.id?card:item):[card,...current]);
      setEditor(null);
      setNotice(message);
    } catch(error) {
      if(previous)setCards(current=>current.map(item=>item.id===previous.id?previous:item));
      setError(error.message);
    } finally {
      saving.current=false;
      setPending(false);
    }
  }
  function move(card,status) {
    if(card?.canEdit&&card.status!==status)save(
      {action:actionPrefix+"move",id:card.id,revision:card.revision,status},"Kartu dipindahkan ke "+status+".",card
    );
  }
  function endDrag(status) {
    const card=activeDrag.current;
    activeDrag.current=null;
    setDragging("");setDropTarget("");
    if(statuses.includes(status))move(card,status);
  }
  function laneAt(event) {
    return document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-kanban-lane]")?.dataset.kanbanLane;
  }
  function submit(event) {
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    save({...form,id:editor.id,revision:editor.revision,kind:tasks?editor.kind:editor.revision?editor.kind:form.kind,
      ...(tasks&&{status:editor.status}),
      ...(!tasks&&{project:project??form.project??""}),due_date:form.due_date||null,
      ...(tasks&&{task_points:Number(editor.task_points??0),task_start_date:form.task_start_date||null,
        party:editor.party??"",task_assignee_id:form.task_assignee_id==="legacy"?undefined:form.task_assignee_id||null}),
      action:actionPrefix+(editor.revision?"edit":"create")},tasks?"Tugas disimpan.":"Catatan disimpan.");
  }
  return <div className="erp-work">
    <header className="module-heading"><h1>{tasks?"Task":"Operasional"}</h1><p>{tasks?"Atur tugas operasional dan pantau statusnya hingga selesai.":"Pantau keputusan dan risiko yang perlu ditindaklanjuti."}</p></header>
    <div className="flex flex-wrap items-center gap-2">
      <Input type="search" className="max-w-xs" aria-label={"Cari "+noun} placeholder="Cari judul atau PIC…" value={query} onChange={event=>setQuery(event.target.value)}/>
      <NativeSelect aria-label={"Jenis "+noun} value={kind} onChange={event=>setKind(event.target.value)}>
        <option value="">Semua jenis</option>{kinds.map(item=><option key={item}>{item}</option>)}
      </NativeSelect>
      {tasks&&<>
        <NativeSelect aria-label="Filter prioritas" value={priority} onChange={event=>setPriority(event.target.value)}>
          <option value="">Semua prioritas</option>{operationTaskPriorities.map(value=><option key={value}>{value}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Urutkan tugas" value={sort} onChange={event=>setSort(event.target.value)}>
          <option value="">Terbaru</option><option value="priority">Prioritas</option><option value="due">Tenggat</option><option value="title">Judul</option>
        </NativeSelect>
        <Button type="button" variant={group?"secondary":"outline"} aria-pressed={group} onClick={()=>setGroup(!group)}>
          <UserRound aria-hidden="true"/>Kelompokkan per PIC
        </Button>
      </>}
      {canCreate&&<Button type="button" className="ml-auto" disabled={pending} onClick={()=>openEditor()}><Plus aria-hidden="true"/>Tambah {noun}</Button>}
    </div>
    {notice&&<p role="status" className="module-note">{notice}</p>}
    {error&&!editor&&<p role="alert" className="text-destructive">{error}</p>}
    <div className={tasks?"grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-4":"grid min-w-0 gap-3 lg:grid-cols-3"} aria-label={tasks?"Papan Kanban Task":"Papan Kanban operasional"}>
      {(tasks?taskColumns:columns).map(({icon:Icon,tone},index)=>{
        const status=statuses[index];
        const lane=visible.filter(item=>(statuses.includes(item.status)?item.status:statuses[0])===status);
        const groups=new Map();
        for(const item of lane) {
          const key=group?(item.task_assignee_id||personName(item)||"Tanpa PIC"):"";
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(item);
        }
        return <div key={status} aria-label={status} role="region" data-kanban-lane={status}
          className={`min-w-0 rounded-xl border p-3 ${dropTarget===status?"border-primary bg-accent":"border-border bg-muted/45"}`}
          onDragOver={event=>{if(activeDrag.current&&!saving.current){event.preventDefault();event.dataTransfer.dropEffect="move";setDropTarget(status);}}}
          onDragLeave={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setDropTarget("");}}
          onDrop={event=>{
            if(!activeDrag.current)return;
            event.preventDefault();endDrag(status);
          }}>
          <div className="mb-3 flex items-center gap-2 px-1">
            <Icon className={`size-4 ${tone}`} aria-hidden="true"/><h2 className="font-semibold">{status}</h2>
            <Badge className="ml-auto" variant="secondary">{lane.length}</Badge>
            {tasks&&canCreate&&<Button type="button" size="icon-sm" variant="ghost" aria-label={"Tambah tugas ke "+status}
              disabled={pending} onClick={()=>openEditor(null,status)}><Plus aria-hidden="true"/></Button>}
          </div>
          <div className="grid min-h-24 content-start gap-2">
            {lane.length===0&&<p className="rounded-lg border border-dashed border-border p-4 text-muted-foreground">{query||kind||priority?"Tidak ada hasil.":"Belum ada "+noun+"."}</p>}
            {[...groups].map(([label,groupCards])=><div key={label} className="grid min-w-0 gap-2">
              {label&&<h3 className="truncate text-xs font-semibold text-muted-foreground">{personName(groupCards[0])||"Tanpa PIC"}</h3>}
              {groupCards.map(item=>{
                const primaryLink=tasks&&taskNoteParts(item.notes).find(part=>part.href);
                return <article key={item.id} className={`grid min-w-0 gap-2 rounded-lg border border-border bg-background p-3 shadow-xs ${tasks?"border-l-[3px] "+taskTones[item.kind]:""} ${item.canEdit&&!pending?"cursor-grab":""} ${dragging===item.id?"opacity-55":""}`}
              draggable={item.canEdit&&!pending} onDragStart={event=>{
                if(!item.canEdit||saving.current||event.target.closest("a")){event.preventDefault();return;}
                activeDrag.current=item;
                event.dataTransfer.effectAllowed="move";
                event.dataTransfer.setData("text/plain",item.id);
                setDragging(item.id);
              }} onDragEnd={()=>endDrag()}>
              <div className="flex items-center justify-between gap-2">
                {tasks&&item.canEdit&&<span className="touch-none cursor-grab rounded p-1 text-muted-foreground" title="Seret untuk memindahkan tugas"
                  onPointerDown={event=>{
                    if(event.pointerType==="mouse"||saving.current)return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    activeDrag.current=item;setDragging(item.id);
                  }}
                  onPointerMove={event=>{
                    if(event.currentTarget.hasPointerCapture(event.pointerId))setDropTarget(laneAt(event)||"");
                  }}
                  onPointerUp={event=>{
                    if(event.currentTarget.hasPointerCapture(event.pointerId))endDrag(laneAt(event));
                  }}
                  onLostPointerCapture={()=>{if(activeDrag.current)endDrag();}}>
                  <GripVertical className="size-4" aria-hidden="true"/>
                </span>}
                {tasks?<span className="text-xs font-semibold">{item.kind}</span>:<Badge variant="secondary">{item.kind}</Badge>}
                {tasks&&<span className={`ml-auto text-xs font-semibold ${priorityTones[item.task_priority]||""}`}>{item.task_priority}</span>}
                {item.canEdit&&<DropdownMenu>
                  <DropdownMenuTrigger asChild><Button type="button" size="icon-sm" variant="ghost"
                    aria-label={"Pindahkan "+item.title} disabled={pending}><Ellipsis aria-hidden="true"/></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">{statuses.filter(next=>next!==status).map(next=>
                    <DropdownMenuItem key={next} onSelect={()=>move(item,next)}>Pindahkan ke {next}</DropdownMenuItem>
                  )}</DropdownMenuContent>
                </DropdownMenu>}
              </div>
              <button type="button" className="min-w-0 break-words text-left font-semibold text-foreground hover:underline"
                onClick={()=>openEditor(item)}>{item.title}</button>
              {!tasks&&names.has(item.project_id)&&<p className="truncate text-xs text-muted-foreground">{names.get(item.project_id)}</p>}
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {personName(item)&&<span className="flex min-w-0 items-center gap-1 break-words"><UserRound className="size-3 shrink-0" aria-hidden="true"/>{personName(item)}</span>}
                {(tasks?[[item.task_start_date,"Mulai"],[item.due_date,"Selesai"]]:[[item.due_date,""]]).map(([when,label])=>when&&
                  <span key={label} className="flex items-center gap-1"><CalendarDays className="size-3" aria-hidden="true"/>
                    {label&&label+" "}<time dateTime={when}>{dateLabel.format(new Date(when))}</time>
                  </span>)}
                {overdue(item,today)&&<span className="font-semibold text-destructive">Lewat tenggat</span>}
                {tasks&&item.task_points>0&&<Badge className="ml-auto tabular-nums" variant="secondary">{item.task_points} pts</Badge>}
              </div>
              {primaryLink&&<div className="flex items-start gap-1.5 text-xs"><Link2 className="mt-0.5 size-3 shrink-0" aria-hidden="true"/>
                <TaskLink href={primaryLink.href}>{primaryLink.text}</TaskLink></div>}
              {tasks&&<span className="text-right text-[10px] uppercase tracking-wide text-muted-foreground">TSK-{item.id.slice(0,8)}</span>}
            </article>;})}</div>)}
          </div>
        </div>;
      })}
    </div>
    {editor&&<Dialog open onOpenChange={open=>{if(!open&&!pending){setEditor(null);setError("");}}}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" onCloseAutoFocus={event=>{event.preventDefault();focus.current?.focus();}}>
        <DialogHeader>
          <DialogTitle>{(editor.revision?(editor.canEdit?"Edit ":"Detail "):"Tambah ")+noun}</DialogTitle>
          <DialogDescription>{editor.revision?editor.kind:tasks?"Isi rincian tugas yang perlu dikerjakan.":"Catat keputusan atau risiko yang perlu ditindaklanjuti."}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <fieldset disabled={pending||readOnly} className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 sm:col-span-2">Judul<Input name="title" defaultValue={editor.title} maxLength={180} required/></label>
            {!tasks&&!editor.revision&&<label className="grid gap-1.5">Jenis<NativeSelect name="kind" defaultValue={editor.kind}>{kinds.map(item=><option key={item}>{item}</option>)}</NativeSelect></label>}
            {!tasks&&<label className="grid gap-1.5">Status<NativeSelect name="status" defaultValue={editor.status}>{statuses.map(item=><option key={item}>{item}</option>)}</NativeSelect></label>}
            {!tasks&&!editor.revision&&!project&&projects.length>0&&<label className="grid min-w-0 gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">Proyek
              <NativeSelect name="project" defaultValue=""><option value="">Tanpa proyek</option>{projects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect>
            </label>}
            {tasks?<label className="grid min-w-0 gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">PIC dari HR
              <NativeSelect name="task_assignee_id" className="w-full" defaultValue={editor.task_assignee_id||(editor.party?"legacy":"")}>
                <option value="">Tanpa PIC</option>
                {!editor.task_assignee_id&&editor.party&&<option value="legacy">{editor.party} (tersimpan)</option>}
                {editor.task_assignee_id&&!personnel.has(editor.task_assignee_id)&&
                  <option value={editor.task_assignee_id}>{editor.party} (tersimpan)</option>}
                {people.map(({id,name,job})=><option key={id} value={id}>{name}{job?" · "+job:""}</option>)}
              </NativeSelect></label>:<label className="grid gap-1.5">PIC<Input name="party" defaultValue={editor.party} maxLength={180}/></label>}
            {tasks&&<label className="grid min-w-0 gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">Prioritas<NativeSelect name="task_priority" className="w-full" defaultValue={editor.task_priority??"Medium"}>
              {operationTaskPriorities.map(value=><option key={value}>{value}</option>)}
            </NativeSelect></label>}
            {tasks&&<label className="grid gap-1.5">Tanggal mulai<Input type="date" name="task_start_date" defaultValue={editor.task_start_date??""}/></label>}
            <label className="grid gap-1.5">{tasks?"Tanggal selesai":"Tenggat"}<Input type="date" name="due_date" defaultValue={editor.due_date??""}/></label>
            {(!tasks||!readOnly)&&<label className="grid gap-1.5 sm:col-span-2">Catatan tindak lanjut
              <Textarea name="notes" rows={4} value={notes} onChange={event=>setNotes(event.target.value)} maxLength={4000}/></label>}
          </fieldset>
          {tasks&&readOnly&&notes&&<div className="whitespace-pre-wrap break-words text-sm">
            <p className="mb-1 font-medium">Catatan tindak lanjut</p>
            {noteParts.map(({text,href},index)=>href?<TaskLink key={index} href={href}>{text}</TaskLink>:<span key={index}>{text}</span>)}
          </div>}
          {!readOnly&&noteLinks.length>0&&<ul aria-label="Tautan dalam catatan" className="grid gap-1 text-sm">
            {noteLinks.map(({text,href},index)=><li key={index}><TaskLink href={href}>{text}</TaskLink></li>)}
          </ul>}
          {error&&<p role="alert" className="text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={()=>{setEditor(null);setError("");}}>Tutup</Button>
            {(!editor.revision||editor.canEdit)&&<Button type="submit" disabled={pending}>{pending?"Menyimpan…":"Simpan"}</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>}
  </div>;
}
