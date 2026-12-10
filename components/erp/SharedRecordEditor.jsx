"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { modules } from "@/lib/erp-model";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Textarea } from "../ui/textarea";

export default function SharedRecordEditor({module,project,row,superuser}) {
  const router=useRouter();
  const [editor,setEditor]=useState(null);
  const [kind,setKind]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const dashboard=module==="dashboard";
  const monetary=module==="sales"||module==="finance";
  const lockedAmount=!!(row?.source_id||row?.lines?.length);
  const label=row?"Edit":"Tambah catatan";
  const config=modules[module];
  const statuses=config?.statuses.filter(status=>superuser||module!=="sales"||!["Disetujui","Dikirim","Menang"].includes(status));

  async function submit(event) {
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    const body={...fields,module,project,id:editor,revision:row?.revision,action:"shared-record-save",
      due_date:fields.due_date||null,amount:Number(fields.amount),paid:Number(fields.paid??0)};
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/erp-work",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||"Catatan gagal disimpan.");
      setEditor(null);
      router.refresh();
    } catch(error) {setError(error.message);} finally {setBusy(false);}
  }

  return <>
    <Button type="button" variant={row?"outline":"default"} size="sm" aria-label={row?"Edit "+row.title:undefined}
      onClick={()=>{setKind(row?.kind??config?.kinds[0]??"");setError("");setEditor(row?.id??crypto.randomUUID());}}>{label}</Button>
    {editor&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setEditor(null);}}>
      <DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{row?"Edit catatan":label}</DialogTitle>
          <DialogDescription>{dashboard?"Catatan bersama di Dashboard.":config.label}</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 sm:col-span-2">Judul<Input name="title" defaultValue={row?.title} maxLength={180} required/></label>
            {!dashboard&&<>
              <label className="grid gap-1.5">Jenis<NativeSelect name="kind" value={kind} disabled={!!row}
                onChange={event=>setKind(event.target.value)}>{config.kinds.map(value=><option key={value}>{value}</option>)}</NativeSelect></label>
              <label className="grid gap-1.5">Status<NativeSelect name="status" defaultValue={row?.status}>
                {statuses.map(value=><option key={value}>{value}</option>)}</NativeSelect></label>
              <label className="grid gap-1.5">Pihak / PIC<Input name="party" defaultValue={row?.party} maxLength={180} readOnly={!!row?.source_id}/></label>
              <label className="grid gap-1.5">Tenggat<Input name="due_date" type="date" defaultValue={row?.due_date??""}/></label>
              {monetary&&<label className="grid gap-1.5">Nilai (Rp)<Input name="amount" type="number" min="0" step="0.01"
                defaultValue={row?.amount??0} readOnly={lockedAmount} required/></label>}
              {kind==="Invoice"&&<label className="grid gap-1.5">Pembayaran (Rp)<Input name="paid" type="number" min="0" step="0.01" defaultValue={row?.paid??0} required/></label>}
            </>}
            <label className="grid gap-1.5 sm:col-span-2">Catatan<Textarea name="notes" rows={4} maxLength={4000} defaultValue={row?.notes}/></label>
          </fieldset>
          {error&&<p role="alert" className="text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setEditor(null)}>Batal</Button>
            <Button disabled={busy}>{busy?"Menyimpan…":"Simpan catatan"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>}
  </>;
}
