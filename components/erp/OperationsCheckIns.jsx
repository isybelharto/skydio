"use client";

import { useState } from "react";
import { CircleCheck, LogIn } from "lucide-react";
import { Button } from "../ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

const timestamp = new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",dateStyle:"medium",timeStyle:"short"});

export default function OperationsCheckIns({rows:initialRows,checkedIn,canSeeTeam,project}) {
  const [rows,setRows]=useState(initialRows);
  const [logged,setLogged]=useState(checkedIn);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");

  async function checkIn() {
    setSaving(true);
    setError("");
    try {
      const query=new URLSearchParams({action:"check-in"});
      if(project)query.set("project",project);
      const response=await fetch("/api/erp-operations?"+query,{method:"POST",
        headers:{"Content-Type":"application/json"},body:"{}"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error);
      setRows(current=>[result,...current.filter(row=>row.id!==result.id)].slice(0,50));
      setLogged(true);
    } catch(error) {
      setError(error.message||"Check-in gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2>Riwayat check-in</h2><p className="text-muted-foreground">{canSeeTeam?"Check-in terbaru tim.":"Check-in terbaru Anda."} Waktu dalam WIB.</p></div>
      {logged?<p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-700">
        <CircleCheck size={16} aria-hidden="true"/>Sudah check-in hari ini
      </p>:<Button type="button" onClick={checkIn} disabled={saving}><LogIn aria-hidden="true"/>{saving?"Mencatat…":"Check-in"}</Button>}
    </div>
    {error&&<p className="mt-3 text-destructive" role="alert">{error}</p>}
    {rows.length?<Table className="mt-3">
      <TableHeader><TableRow><TableHead scope="col">Pengguna</TableHead><TableHead scope="col">Check-in (WIB)</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map(row=><TableRow key={row.id}>
        <TableCell className="font-medium">{row.actor_name||"—"}</TableCell>
        <TableCell><time dateTime={row.checked_in_at}>{timestamp.format(new Date(row.checked_in_at))}</time></TableCell>
      </TableRow>)}</TableBody>
    </Table>:<p className="module-empty">Belum ada check-in.</p>}
  </section>;
}
