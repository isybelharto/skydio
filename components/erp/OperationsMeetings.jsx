"use client";

import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Textarea } from "../ui/textarea";

const types = {internal:"Meeting Internal",external:"Meeting External"};
const dateLabel = new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"UTC"});

export default function OperationsMeetings({rows:initialRows,project,canUpload}) {
  const [rows,setRows]=useState(initialRows);
  const [filter,setFilter]=useState("");
  const [editor,setEditor]=useState(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const visible=rows.filter(row=>!filter||row.meeting_type===filter);

  function open(type) {
    setError("");
    setNotice("");
    setEditor({id:crypto.randomUUID(),type});
  }

  async function upload(event) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    form.set("id",editor.id);
    form.set("meeting_type",editor.type);
    setError("");
    if(form.get("file")?.size>3*1024*1024){
      setError("Ukuran file maksimal 3 MB.");
      return;
    }
    setSaving(true);
    try {
      const query=new URLSearchParams({action:"meeting"});
      if(project)query.set("project",project);
      const response=await fetch("/api/erp-operations?"+query,{method:"POST",body:form});
      if(response.status===413)throw new Error("Ukuran file melebihi batas unggahan.");
      const result=await response.json();
      if(!response.ok)throw new Error(result.error);
      setRows(current=>[result,...current.filter(row=>row.id!==result.id)]
        .sort((a,b)=>b.meeting_date.localeCompare(a.meeting_date)).slice(0,100));
      setFilter("");
      setNotice("Notulen berhasil disimpan.");
      setEditor(null);
    } catch(error) {
      setError(error.message||"Notulen gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>Arsip notulen (MoM)</h2>
      {canUpload&&<div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={()=>open("internal")}><Plus aria-hidden="true"/>Meeting Internal</Button>
        <Button type="button" onClick={()=>open("external")}><Plus aria-hidden="true"/>Meeting External</Button>
      </div>}
    </div>
    <div className="mt-3 flex flex-wrap gap-2" aria-label="Filter jenis rapat">
      {[["","Semua"],...Object.entries(types)].map(([value,label])=><Button type="button" key={value}
        size="sm" variant={filter===value?"secondary":"ghost"} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}</Button>)}
    </div>
    {notice&&<p role="status" className="mt-3">{notice}</p>}
    {visible.length?<Table className="mt-3">
      <TableHeader><TableRow>
        {["Tanggal rapat","Jenis","Ringkasan","File MoM"].map(label=><TableHead key={label} scope="col">{label}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{visible.map(row=><TableRow key={row.id}>
        <TableCell><time dateTime={row.meeting_date}>{dateLabel.format(new Date(row.meeting_date))}</time></TableCell>
        <TableCell><Badge variant="secondary">{types[row.meeting_type]}</Badge></TableCell>
        <TableCell className="max-w-lg min-w-40 whitespace-pre-wrap break-words">{row.summary}</TableCell>
        <TableCell><Button asChild variant="outline" size="sm">
          <a href={"/api/erp-operations?file="+encodeURIComponent(row.id)} aria-label={"Unduh "+row.file_name}>
            <Download aria-hidden="true"/><span className="max-w-40 truncate">{row.file_name}</span>
          </a>
        </Button></TableCell>
      </TableRow>)}</TableBody>
    </Table>:<p className="module-empty">{filter?"Belum ada notulen untuk jenis rapat ini.":"Belum ada notulen rapat."}</p>}
    {editor&&<Dialog open onOpenChange={open=>{if(!open&&!saving)setEditor(null);}}>
      <DialogContent showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>Tambah {types[editor.type]}</DialogTitle>
          <DialogDescription>Simpan tanggal, ringkasan, dan file notulen rapat.</DialogDescription>
        </DialogHeader>
        <form onSubmit={upload} className="grid gap-4">
          <fieldset disabled={saving} className="grid gap-3">
            <label className="grid gap-1.5">Tanggal rapat<Input name="meeting_date" type="date" required/></label>
            <label className="grid gap-1.5">Ringkasan<Textarea name="summary" rows={4} maxLength={4000} required/></label>
            <label className="grid gap-1.5">File MoM
              <Input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.odt,.png,.jpg,.jpeg" required/>
              <span className="text-xs text-muted-foreground">Dokumen atau gambar, maksimal 3 MB.</span>
            </label>
          </fieldset>
          {error&&<p className="text-destructive" role="alert">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={()=>setEditor(null)}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving?"Mengunggah…":"Simpan notulen"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>}
  </section>;
}
