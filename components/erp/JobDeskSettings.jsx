"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

export default function JobDeskSettings() {
  const [rows,setRows]=useState(null);
  const [dialog,setDialog]=useState(null);
  const [busy,setBusy]=useState(false);
  const [loadError,setLoadError]=useState("");
  const [saveError,setSaveError]=useState("");
  const [notice,setNotice]=useState("");
  const load=useCallback(async signal=>{
    setLoadError("");
    try {
      const response=await fetch("/api/erp-work?area=job-desks",{cache:"no-store",signal});
      if (!response.ok) throw Error("Daftar Job desk belum dapat dimuat.");
      setRows(await response.json());
    } catch (error) {
      if (!signal?.aborted) setLoadError("Daftar Job desk belum dapat dimuat.");
    }
  },[]);

  useEffect(()=>{
    const controller=new AbortController();
    load(controller.signal);
    return ()=>controller.abort();
  },[load]);

  function open(mode,row) {
    setSaveError("");
    setNotice("");
    setDialog({mode,row});
  }

  async function submit(event) {
    event.preventDefault();
    const {mode,row}=dialog;
    const name=new FormData(event.currentTarget).get("name");
    setBusy(true);
    setSaveError("");
    try {
      const response=await fetch("/api/erp-work",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"job-desk-"+mode,id:row?.id,previous:row?.name,name})
      });
      const result=await response.json();
      if (!response.ok) throw Error(result.error);
      setRows(current=>{
        const remaining=current.filter(item=>item.id!==result.jobDesk.id);
        if (mode!=="delete") remaining.push(result.jobDesk);
        return remaining.sort((a,b)=>a.name.localeCompare(b.name,"id"));
      });
      setDialog(null);
      setNotice(mode==="delete"?"Job desk dihapus dari pilihan.":"Job desk disimpan.");
    } catch (error) {
      setSaveError(error.message||"Job desk gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2>Job desk</h2>
        <p className="text-muted-foreground">Daftar pilihan untuk personel HR dan penugasan proyek.</p>
      </div>
      <Button type="button" disabled={!rows} onClick={()=>open("create")}><Plus aria-hidden="true"/>Tambah Job desk</Button>
    </div>
    {notice&&<p role="status" className="mt-3">{notice}</p>}
    {loadError?<div className="mt-3 flex flex-wrap items-center gap-2">
      <p role="alert">{loadError}</p><Button variant="outline" size="sm" onClick={()=>load()}>Coba lagi</Button>
    </div>:!rows?<p className="module-empty" role="status">Memuat Job desk…</p>:rows.length?
      <Table className="mt-3">
        <TableHeader><TableRow><TableHead scope="col">Nama Job desk</TableHead><TableHead scope="col" className="text-right">Aksi</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map(row=><TableRow key={row.id}>
          <TableCell className="whitespace-normal break-words">{row.name}</TableCell>
          <TableCell><div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" aria-label={"Edit "+row.name} onClick={()=>open("edit",row)}>Edit</Button>
            <Button type="button" variant="outline" size="sm" aria-label={"Hapus "+row.name} onClick={()=>open("delete",row)}>Hapus</Button>
          </div></TableCell>
        </TableRow>)}</TableBody>
      </Table>:<p className="module-empty">Belum ada Job desk.</p>}
    {dialog&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setDialog(null)}}><DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>{{create:"Tambah",edit:"Edit",delete:"Hapus"}[dialog.mode]} Job desk</DialogTitle>
        <DialogDescription>{dialog.mode==="delete"
          ? `“${dialog.row.name}” akan dihapus dari pilihan. Data personel dan penugasan yang sudah tersimpan tetap utuh.`
          : dialog.mode==="edit"?"Nama baru berlaku untuk pilihan berikutnya. Catatan yang sudah tersimpan tetap memakai nama lama.":"Isi nama Job desk yang akan tersedia di formulir."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4">
        {dialog.mode!=="delete"&&<label className="grid gap-1.5">Nama Job desk<Input name="name" required maxLength={180} autoFocus defaultValue={dialog.row?.name} disabled={busy}/></label>}
        {saveError&&<p role="alert" className="text-destructive">{saveError}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>setDialog(null)}>Batal</Button>
          <Button variant={dialog.mode==="delete"?"destructive":"default"} disabled={busy}>
            {busy?"Memproses…":dialog.mode==="delete"?"Hapus":"Simpan"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent></Dialog>}
  </section>;
}
