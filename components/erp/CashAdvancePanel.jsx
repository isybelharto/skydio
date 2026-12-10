"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Textarea } from "../ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

const statusLabels = { pending:"Menunggu persetujuan",approved:"Disetujui",rejected:"Ditolak" };
const statusColors = { pending:"bg-amber-50 text-amber-900",approved:"bg-emerald-50 text-emerald-900",rejected:"bg-red-50 text-red-900" };
const formatDate = new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"Asia/Jakarta"});
const formatAmount = new Intl.NumberFormat("id-ID");

export default function CashAdvancePanel({rows:initialRows,people,canSubmit,canDecide}) {
  const [rows,setRows]=useState(initialRows);
  const [dialog,setDialog]=useState(null);
  const [amount,setAmount]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const nameFor=id=>people.find(person=>person.id===id)?.name||"Personel tidak tersedia";

  function open(data) {
    setError("");
    setNotice("");
    setAmount("");
    setDialog(data);
  }

  async function submit(event) {
    event.preventDefault();
    const {row,status,id}=dialog;
    const fields=new FormData(event.currentTarget);
    const body=row?{action:"cash-advance-decide",id:row.id,status}:{
      action:"cash-advance-submit",id,member:fields.get("member"),amount:Number(amount),purpose:fields.get("purpose")
    };
    setBusy(true);
    setError("");
    try {
      const response=await fetch("/api/erp-work",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
      });
      const result=await response.json();
      if (!response.ok) throw Error(result.error);
      setRows(current=>current.some(item=>item.id===result.request.id)?
        current.map(item=>item.id===result.request.id?result.request:item):[result.request,...current]);
      setNotice(row?"Keputusan disimpan.":"Pengajuan dikirim.");
      setDialog(null);
    } catch(error) {
      setError(error.message||"Pengajuan gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>Daftar pengajuan</h2>
      {canSubmit&&<Button type="button" disabled={!people.length} onClick={()=>open({id:crypto.randomUUID()})}>
        <Plus aria-hidden="true"/>Buat pengajuan
      </Button>}
    </div>
    {canSubmit&&!people.length&&<p className="mt-3 text-muted-foreground">Tambahkan personel di HR untuk membuat pengajuan.</p>}
    {notice&&<p role="status" className="mt-3">{notice}</p>}
    {rows.length?<Table className="mt-3">
      <TableHeader><TableRow>
        {["Tanggal","Personel","Keperluan","Nominal","Status",...(canDecide?["Aksi"]:[])].map(label=>
          <TableHead key={label} scope="col" className={label==="Nominal"?"text-right":undefined}>{label}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{rows.map(row=><TableRow key={row.id}>
        <TableCell>{formatDate.format(new Date(row.created_at))}</TableCell>
        <TableCell>{nameFor(row.member_id)}</TableCell>
        <TableCell className="min-w-36 whitespace-pre-wrap break-words">{row.purpose}</TableCell>
        <TableCell className="text-right tabular-nums">Rp {formatAmount.format(row.amount_rupiah)}</TableCell>
        <TableCell><span className={"rounded-full px-2 py-1 text-xs font-medium "+statusColors[row.status]}>{statusLabels[row.status]}</span></TableCell>
        {canDecide&&<TableCell>{row.status==="pending"?<div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={()=>open({row,status:"rejected"})}>Tolak</Button>
          <Button type="button" size="sm" onClick={()=>open({row,status:"approved"})}>Setujui</Button>
        </div>:"—"}</TableCell>}
      </TableRow>)}</TableBody>
    </Table>:<p className="module-empty">Belum ada pengajuan Cash Advance.</p>}
    {dialog&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setDialog(null)}}><DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>{dialog.row?(dialog.status==="approved"?"Setujui pengajuan":"Tolak pengajuan"):"Pengajuan Cash Advance"}</DialogTitle>
        <DialogDescription>{dialog.row?
          nameFor(dialog.row.member_id)+" · Rp "+formatAmount.format(dialog.row.amount_rupiah):
          "Isi personel, nominal, dan keperluan uang muka."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4">
        {!dialog.row&&<>
          <label className="grid gap-1.5">Personel
            <NativeSelect name="member" required defaultValue="" disabled={busy}>
              <option value="" disabled>Pilih personel</option>
              {people.map(({id,name})=><option key={id} value={id}>{name}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-1.5">Nominal (Rp)
            <Input name="amount" inputMode="numeric" required disabled={busy} placeholder="0"
              value={amount?formatAmount.format(Number(amount)):""}
              onChange={event=>setAmount(event.target.value.replace(/[^0-9]/g,"").replace(/^0+/,"").slice(0,12))}/>
          </label>
          <label className="grid gap-1.5">Keperluan
            <Textarea name="purpose" required maxLength={2000} rows={3} disabled={busy}/>
          </label>
        </>}
        {error&&<p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>setDialog(null)}>Batal</Button>
          <Button disabled={busy} variant={dialog.status==="rejected"?"destructive":"default"}>
            {busy?"Memproses…":dialog.status==="rejected"?"Tolak":dialog.status==="approved"?"Setujui":"Kirim pengajuan"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent></Dialog>}
  </section>;
}
