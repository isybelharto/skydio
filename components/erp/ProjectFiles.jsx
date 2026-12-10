"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { maxErpUploadBytes, uploadToCloudeka } from "@/lib/erp/cloudeka-upload.mjs";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

async function request(url, body, signal) {
  const response = await fetch(url, body === undefined ? { cache:"no-store", signal } : {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || "Dokumen proyek belum dapat diakses.");
    error.status = response.status;
    throw error;
  }
  return result;
}

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Jakarta"
});

function UploadDate({value}) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return <>—</>;
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)} WIB</time>;
}

async function sendFile(file, ticket, finish, onProgress) {
  if (ticket.completed) return;
  onProgress(0);
  try {
    await uploadToCloudeka(file, ticket, ratio => onProgress(Math.min(99, Math.round(ratio * 100))));
  } catch (uploadError) {
    // The PUT may have succeeded even though its response never reached the browser.
    try { await finish(); } catch (finishError) {
      if ([401,403,404].includes(finishError.status)) throw finishError;
      throw uploadError;
    }
    return;
  }
  await finish();
}

function DocumentForm({row, base, onClose, onSaved, onRefresh}) {
  const editing = Boolean(row);
  const [title, setTitle] = useState(row?.title || row?.file_name || "");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const attempt = useRef(null);
  const inFlight = useRef(false);
  const trimmed = title.trim();
  const rowParam = editing ? "&id=" + encodeURIComponent(row.id) : "";

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!trimmed) { setError("Isi judul dokumen."); return; }
    if ((!editing || file) && (!file?.size || file.size > maxErpUploadBytes)) {
      setError("Pilih file berukuran 1 byte sampai 1 GB."); return;
    }
    if (!attempt.current || attempt.current.file !== file || attempt.current.title !== trimmed) {
      attempt.current = {id:crypto.randomUUID(), title:trimmed, file};
    }
    const {id} = attempt.current;
    inFlight.current = true;
    setLoading(true); setError(""); setProgress(null);
    try {
      if (editing) {
        const change = {title:trimmed, revision:row.revision, changeId:id};
        if (file) {
          const body = {...change, name:file.name, size:file.size};
          const ticket = await request(base + "replace-start" + rowParam, body);
          await sendFile(file, ticket, () => request(base + "replace-finish" + rowParam, body), setProgress);
        } else {
          await request(base + "edit" + rowParam, change);
        }
      } else {
        const ticket = await request(base + "start", {id, title:trimmed, name:file.name, size:file.size});
        await sendFile(file, ticket, () => request(base + "finish&id=" + encodeURIComponent(id), {}), setProgress);
      }
      onSaved(editing ? "Perubahan dokumen disimpan." : "Dokumen berhasil diunggah.");
    } catch (cause) {
      setError(cause.message);
      if ([403,404,409].includes(cause.status)) onRefresh();
    } finally {
      inFlight.current = false; setLoading(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}>
    <DialogContent showCloseButton={!loading}>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit dokumen" : "Unggah dokumen"}</DialogTitle>
        <DialogDescription>{editing ? "Ubah judul atau pilih file pengganti. Maksimal 1 GB." : "Isi judul, lalu pilih file hingga 1 GB."}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <label className="grid gap-1.5">Judul dokumen
          <Input name="title" value={title} onChange={e => setTitle(e.target.value)} autoFocus maxLength={180} required disabled={loading}/>
        </label>
        <label className="grid gap-1.5">{editing ? "Ganti file (opsional)" : "File dokumen"}
          <Input name="file" type="file" required={!editing} disabled={loading || !trimmed}
            onChange={e => setFile(e.target.files?.[0] || null)}/>
          {editing && <span className="break-all text-xs text-muted-foreground">File saat ini · {row.file_name}</span>}
        </label>
        {loading && progress !== null && <div className="grid gap-1">
          <progress aria-label="Progres unggahan" value={progress} max={100} className="w-full"/>
          <span className="text-xs text-muted-foreground">{progress}%</span>
        </div>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={loading} onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={loading || !trimmed || (!editing && !file)}>
            {loading ? (file ? "Mengunggah…" : "Menyimpan…") : editing ? "Simpan" : "Unggah"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function DeleteDocument({row, base, onClose, onSaved, onRefresh}) {
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  async function remove() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await request(base + "delete&id=" + encodeURIComponent(row.id), {revision:row.revision});
      onSaved("Dokumen dihapus.");
    } catch (cause) {
      setError(cause.message); onRefresh();
    } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>Hapus dokumen?</DialogTitle>
        <DialogDescription>Dokumen “{row.title}” dan file unggahannya akan dihapus dari proyek ini.</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={remove}>{busy ? "Menghapus…" : "Hapus dokumen"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export default function ProjectFiles({project, legacy=[]}) {
  const [documentPreview,setDocumentPreview]=useState(null);
  const base = "/api/erp-project-studio?project=" + encodeURIComponent(project) + "&documents=";
  const [data,setData] = useState(null), [error,setError] = useState("");
  const [dialog,setDialog] = useState(null), [notice,setNotice] = useState("");
  const latestLoad = useRef(null);
  const refresh = useCallback(async () => {
    latestLoad.current?.abort();
    const controller = new AbortController();
    latestLoad.current = controller;
    try {
      const next = await request(base + "list", undefined, controller.signal);
      if (!controller.signal.aborted) { setData(next); setError(""); }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message);
    }
  }, [base]);
  useEffect(() => {
    refresh();
    return () => latestLoad.current?.abort();
  }, [refresh]);

  function openDialog(mode,row) {setNotice(""); setDialog({mode,row});}
  function saved(message) {setDialog(null); setNotice(message); refresh();}
  const rows = data?.rows || [];
  const dialogProps = {base, row:dialog?.row, onClose:() => setDialog(null), onSaved:saved, onRefresh:refresh};

  return <section>
    <div className="project-toolbar">
      <h2>Dokumen proyek</h2>
      {data?.canEdit && <Button type="button" onClick={() => openDialog("create")}><Plus aria-hidden="true"/>Unggah dokumen</Button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-destructive">{error}</p>
      <Button type="button" size="sm" variant="outline" onClick={refresh}>Muat ulang</Button></div>}
    {!data && !error && <p role="status">Memuat dokumen…</p>}
    {data && !rows.length && !legacy.length && <p className="project-empty">Belum ada dokumen pada proyek ini.</p>}
    {(rows.length > 0 || legacy.length > 0) && <Table>
      <TableHeader><TableRow>
        <TableHead>Judul dokumen</TableHead><TableHead>Diunggah oleh</TableHead>
        <TableHead>Tanggal unggah</TableHead><TableHead>Aksi</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {rows.map(row => <TableRow key={row.id}>
          <TableCell><div className="grid gap-1 whitespace-normal break-words">
            <span className="font-medium">{row.title || row.file_name}</span>
            {row.title !== row.file_name && <span className="break-all text-xs text-muted-foreground">{row.file_name}</span>}
            {row.deleting && <span className="text-xs text-muted-foreground">Penghapusan tertunda</span>}
          </div></TableCell>
          <TableCell>{row.uploader_name}</TableCell>
          <TableCell><UploadDate value={row.uploaded_at || row.created_at}/></TableCell>
          <TableCell><div className="flex flex-wrap gap-2">
            {!row.deleting && data.canDownload!==false && <Button asChild size="sm" variant="outline"><a href={base + "download&id=" + encodeURIComponent(row.id)}
              aria-label={"Unduh " + row.title}><Download aria-hidden="true"/>Unduh</a></Button>}
            {!row.deleting&&data.canDownload===false&&<Button size="sm" type="button" variant="outline" onClick={()=>setDocumentPreview({id:row.id,title:row.title})}>Lihat dokumen</Button>}
            {row.can_edit && <Button size="sm" type="button" variant="outline" aria-label={"Edit " + row.title}
              onClick={() => openDialog("edit", row)}><Pencil aria-hidden="true"/>Edit</Button>}
            {row.can_delete && <Button size="sm" type="button" variant="outline" aria-label={"Hapus " + row.title}
              onClick={() => openDialog("delete", row)}><Trash2 aria-hidden="true"/>{row.deleting ? "Coba hapus lagi" : "Hapus"}</Button>}
          </div></TableCell>
        </TableRow>)}
        {legacy.map(row => <TableRow key={"legacy-" + row.id}>
          <TableCell>{row.name}<div className="text-xs text-muted-foreground">{[row.type,row.version].filter(Boolean).join(" · ")}</div></TableCell>
          <TableCell>{row.uploader_name || "—"}</TableCell><TableCell><UploadDate value={row.uploaded_at || row.created_at}/></TableCell>
          <TableCell>—</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {documentPreview&&<Dialog open onOpenChange={open=>{if(!open)setDocumentPreview(null);}}><DialogContent className="sm:max-w-5xl"><DialogHeader><DialogTitle>{documentPreview.title||"Pratinjau dokumen"}</DialogTitle></DialogHeader><iframe title={documentPreview.title||"Pratinjau dokumen"} src={base+"preview&id="+encodeURIComponent(documentPreview.id)+"#toolbar=0&navpanes=0"} className="h-[75dvh] w-full border-0"/></DialogContent></Dialog>}
    {dialog && (dialog.mode === "delete" ? <DeleteDocument {...dialogProps}/> : <DocumentForm {...dialogProps}/>)}
  </section>;
}
