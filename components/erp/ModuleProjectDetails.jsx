"use client";

import { useEffect, useState } from "react";
import { ProjectRegister } from "./ProjectRoom";
import { NativeSelect } from "../ui/native-select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";

export default function ModuleProjectDetails({ sections, projects, initialProject }) {
  const [project,setProject]=useState(initialProject || "");
  const [overview,setOverview]=useState(null);
  const [status,setStatus]=useState("");
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const {signal}=controller;
    const value=project;
    async function load() {
    setOverview(null);
    setStatus(value?"Memuat data proyek…":"");
    if (!value) return;
    try {
      const response=await fetch("/api/erp-work?area=project&project="+encodeURIComponent(value),{cache:"no-store",signal});
      if(!response.ok) throw Error();
      const data=await response.json();
      if(signal.aborted)return;
      setOverview(data.overview);
      setStatus("");
    } catch {
      if(!signal?.aborted) setStatus("Data proyek belum tersedia.");
    }
    }
    load();
    return ()=>controller.abort();
  },[open,project]);
  return <details className="project-detail-panel" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Perincian per proyek</summary>
    <NativeSelect value={project} onChange={event=>{setOverview(null);setProject(event.target.value)}} aria-label="Pilih proyek untuk perincian">
      <option value="">Pilih proyek</option>
      {projects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </NativeSelect>
    {status&&<p role="status">{status}</p>}
    {overview&&<Tabs defaultValue={sections[0]}>
      <TabsList className="project-tabs" aria-label="Jenis perincian">{sections.map(section=><TabsTrigger key={section} value={section}>{section}</TabsTrigger>)}</TabsList>
      {sections.map(section=><TabsContent key={section} value={section}><ProjectRegister overview={overview} section={section}/></TabsContent>)}
    </Tabs>}
  </details>;
}
