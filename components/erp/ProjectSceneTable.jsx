"use client";
import {useEffect,useState} from "react";
import {ArrowUpRight,ChevronLeft,ChevronRight,Search} from "lucide-react";
import {sceneTableRows,scenePage} from "@/lib/erp/scene-table.mjs";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {NativeSelect} from "../ui/native-select";
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from "../ui/table";

export default function ProjectSceneTable({project}){
  const [data,setData]=useState(null),[error,setError]=useState(""),[query,setQuery]=useState("");
  const [episode,setEpisode]=useState(""),[page,setPage]=useState(1),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setError("");
    fetch("/api/erp-project-studio?project="+encodeURIComponent(project),{signal:controller.signal,cache:"no-store"})
      .then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error||"Data Scene belum tersedia.");return body;})
      .then(body=>{if(!controller.signal.aborted)setData(body.rows);})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause.message);});
    return()=>controller.abort();
  },[project,attempt]);
  const result=scenePage(sceneTableRows(data,{query,episode}),page);
  const href=id=>"/project?"+new URLSearchParams({project,tab:"storyline",scene:id}).toString();
  const first=Math.max(1,Math.min(result.page-2,result.pages-4));
  const pageNumbers=Array.from({length:Math.min(5,result.pages)},(_,index)=>first+index);
  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="relative w-full sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true"/>
        <Input type="search" aria-label="Cari Scene" className="pl-9" placeholder="Cari kode, judul, Episode, atau Plot…" value={query}
          onChange={event=>{setQuery(event.target.value);setPage(1);}}/></div>
      <label className="grid min-w-48 gap-1 text-xs text-muted-foreground">Episode
        <NativeSelect value={episode} onChange={event=>{setEpisode(event.target.value);setPage(1);}}>
          <option value="">Semua Episode</option>{(data?.Episode||[]).map(row=><option key={row.id} value={row.id}>Episode {row.Episode} · {row.Judul}</option>)}
        </NativeSelect>
      </label>
    </div>
    {error&&<div role="alert" className="flex flex-wrap items-center gap-2"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={()=>setAttempt(value=>value+1)}>Coba lagi</Button></div>}
    {!data&&!error?<p role="status" className="text-sm text-muted-foreground">Memuat Scene…</p>:data&&<>
      <Table className="min-w-[1100px]">
        <TableHeader><TableRow>{["Kode Scene","Episode","Plot","Judul Scene","Timecode","Scenario","Aksi"].map(label=><TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{result.rows.map(row=><TableRow key={row.id}>
          <TableCell className="whitespace-nowrap font-medium"><a className="text-primary underline-offset-4 hover:underline" href={href(row.id)}>{row["Kode scene"]||"Scene tanpa kode"}</a></TableCell>
          <TableCell className="min-w-48 max-w-56 whitespace-normal text-sm">{row.episodeLabel}</TableCell>
          <TableCell className="min-w-40 max-w-48 whitespace-normal text-sm">{row.plotLabel}</TableCell>
          <TableCell className="max-w-64 whitespace-normal break-words font-medium">{row["Judul scene"]||"—"}</TableCell>
          <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{row.Timecode||"—"}</TableCell>
          <TableCell className="min-w-48 max-w-xs whitespace-normal break-words"><p className="line-clamp-2 text-sm text-muted-foreground">{row.Scenario||"—"}</p></TableCell>
          <TableCell><Button asChild size="sm" variant="outline"><a href={href(row.id)} aria-label={"Buka shot "+row["Kode scene"]}>Buka shot<ArrowUpRight aria-hidden="true"/></a></Button></TableCell>
        </TableRow>)}
        {!result.total&&<TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">{query||episode?"Tidak ada Scene yang cocok.":"Belum ada Scene pada proyek ini."}</TableCell></TableRow>}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">Menampilkan {result.start}–{result.end} dari {result.total} Scene · 20 per halaman</p>
        <nav aria-label="Halaman daftar Scene" className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="outline" disabled={result.page===1} onClick={()=>setPage(result.page-1)} aria-label="Halaman sebelumnya"><ChevronLeft aria-hidden="true"/></Button>
          {pageNumbers.map(number=><Button key={number} size="sm" variant={number===result.page?"default":"outline"} aria-label={"Halaman "+number} aria-current={number===result.page?"page":undefined} onClick={()=>setPage(number)}>{number}</Button>)}
          <Button size="sm" variant="outline" disabled={result.page===result.pages} onClick={()=>setPage(result.page+1)} aria-label="Halaman berikutnya"><ChevronRight aria-hidden="true"/></Button>
        </nav>
      </div>
    </>}
  </div>;
}
