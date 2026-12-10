"use client";

import { useRef, useState } from "react";
import { ArrowLeft, Download, FilePenLine, Forward, Inbox, Mail, MailOpen, Paperclip, Pencil, RefreshCw, Reply, Search, Send, Settings2, Trash2, X } from "lucide-react";
import { ATTACHMENT_ACCEPT, MAIL_LIMITS, validateAttachmentMetadata } from "@/lib/erp/mail-attachment-policy.mjs";
import { Alert, AlertDescription } from "../ui/alert";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { Field, FieldGroup, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/input-group";
import { Textarea } from "../ui/textarea";
import styles from "./EmailWorkspace.module.css";

const stamp = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
const showDate = value => Number.isFinite(Date.parse(value)) ? stamp.format(new Date(value)) + " WIB" : "—";
const blankDraft = () => ({ to: "", subject: "", text: "", replyTo:null });
const hasContent = value => [value.to,value.subject,value.text].some(part => part.trim());

const fileSize = size => size < 1024 * 1024 ? `${Math.max(1, Math.ceil(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
async function request(suffix, body, files = []) {
  let options = {cache:"no-store"};
  if (body && files.length) {
    const form = new FormData();
    for (const name of ["to","subject","text"]) form.set(name,body[name]);
    if(body.replyTo)form.set('replyTo',JSON.stringify(body.replyTo));
    for (const file of files) form.append("attachments",file,file.name);
    options = {method:"POST",body:form};
  } else if (body) options = {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)};
  const response = await fetch("/api/erp-email" + suffix, options);
  let data;
  try { data = await response.json(); } catch { throw new Error(`Permintaan email gagal (${response.status}).`); }
  if (!response.ok) throw new Error(data.error || "Permintaan email gagal.");
  return data;
}

export default function EmailWorkspace({ address, configured, port }) {
  const [view, setView] = useState("inbox");
  const [rows, setRows] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");
  const [compose, setCompose] = useState(false);
  const [review, setReview] = useState(false);
  const [draft, setDraft] = useState(blankDraft);
  const [attachments, setAttachments] = useState([]);
  const [draftNote, setDraftNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const reader = useRef(null);
  const listHeading = useRef(null);
  const composeTrigger = useRef(null);
  const searchInput = useRef(null);
  const fileInput = useRef(null);
  const savedDraft = hasContent(draft) || attachments.length > 0;
  const searching = query.trim().toLocaleLowerCase("id-ID");
  const visibleRows = rows?.filter(row => `${row.from || ""} ${row.subject || ""}`.toLocaleLowerCase("id-ID").includes(searching)) || [];

  async function run(action, callback) {
    if (lock.current) return;
    lock.current = true;
    setError(""); setNotice(""); setBusy(action);
    try { await callback(); }
    catch (failure) { setError(failure.message || "Permintaan email gagal."); }
    finally { lock.current = false; setBusy(""); }
  }

  function navigate(next) {
    setError(""); setView(next);
  }

  function openCompose(nextDraft) {
    if (nextDraft) { setDraft(nextDraft); setAttachments([]); }
    setError(""); setNotice(""); setReview(false); setCompose(true);
  }

  function backToInbox() {
    setMessage(null); setError("");
    requestAnimationFrame(() => listHeading.current?.focus());
  }

  function showMessage(id,folder=view==='sent'?'sent':'inbox') {
    run("reading", async () => {
      const content = await request("?message=" + encodeURIComponent(id)+"&folder="+folder);
      setMessage({ ...content, id, folder });
      requestAnimationFrame(() => reader.current?.focus());
    });
  }

  function prepareResponse(forward = false) {
    const recipient = message.replyAddress || message.from?.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1]
      || message.from?.match(/^[^\s<>]+@[^\s<>]+$/)?.[0] || "";
    const prefix = forward ? "Fwd:" : "Re:";
    const subject = message.subject || "(Tanpa subjek)";
    const text = `\n\n${forward ? "---------- Pesan diteruskan ----------" : "---------- Pesan sebelumnya ----------"}\nDari: ${message.from || "—"}\nTanggal: ${showDate(message.date)}\nSubjek: ${subject}\n\n${message.text || ""}`;
    openCompose({ to: forward ? "" : recipient, subject: subject.toLowerCase().startsWith(prefix.toLowerCase()) ? subject : `${prefix} ${subject}`, text,replyTo:forward?null:{id:message.id,folder:message.folder||'inbox'} });
    setDraftNote(forward && message.attachments?.length ? "Lampiran pesan asal tidak otomatis diteruskan. Unduh dan tambahkan kembali file yang ingin disertakan." : "");
  }

  function addAttachments(event) {
    const next = [...attachments,...Array.from(event.target.files || [])];
    event.target.value = "";
    try { validateAttachmentMetadata(next); setAttachments(next); setError(""); }
    catch (failure) { setError(failure.message); }
  }

  function downloadAttachment(file) {
    run("download",async () => {
      const response = await fetch(`/api/erp-email?message=${encodeURIComponent(message.id)}&folder=${message.folder||'inbox'}&attachment=${encodeURIComponent(file.id)}`,{cache:"no-store"});
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error || "Lampiran belum dapat diunduh.");
      }
      const blob = await response.blob();
      if (blob.size > MAIL_LIMITS.downloadBytes) throw new Error("Lampiran melebihi batas unduhan 10 MB.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = file.filename; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url),1000);
      setNotice(`Lampiran ${file.filename} siap diunduh.`);
    });
  }

  const openInbox = (folder=view==='sent'?'sent':'inbox') => run("inbox", async () => setRows(await request("?folder="+folder)));
  function switchFolder(folder) {setView(folder);setMessage(null);setRows(null);setQuery('');openInbox(folder);}
  const reading = busy === "reading";

  return <section className={styles.workspace} aria-label="SKYDIO Mail">
    <header className={styles.header}>
      <div className={styles.identity}>
        <span className={styles.mailMark}><Mail size={21} aria-hidden="true" /></span>
        <div className="min-w-0"><p className={styles.brand}>SKYDIO <span>Mail</span></p><p className={styles.address}>{address}</p></div>
      </div>
      <div className={styles.search} role="search" aria-label="Pencarian inbox">
        <InputGroup>
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput ref={searchInput} type="search" aria-label="Cari pengirim atau subjek" placeholder="Cari pengirim atau subjek" value={query} disabled={view === "settings" || !!message || reading} onChange={event => setQuery(event.target.value)} />
          {query && <InputGroupAddon align="inline-end"><InputGroupButton type="button" size="icon-sm" aria-label="Hapus pencarian" onClick={() => { setQuery(""); searchInput.current?.focus(); }}><X aria-hidden="true" /></InputGroupButton></InputGroupAddon>}
        </InputGroup>
      </div>
      <Badge variant="outline" className={styles.configuration}>{configured ? "Konfigurasi tersedia" : "Belum dikonfigurasi"}</Badge>
    </header>

    <div className={styles.body}>
      <aside className={styles.sidebar}>
        <Button ref={composeTrigger} type="button" className={styles.composeButton} disabled={!configured || !!busy} onClick={() => openCompose()}><Pencil data-icon="inline-start" aria-hidden="true" />Tulis email</Button>
        <nav aria-label="Menu email" className={styles.navigation}>
          <Button type="button" variant={view === "inbox" ? "secondary" : "ghost"} aria-current={view === "inbox" ? "page" : undefined} disabled={!!busy} onClick={() => switchFolder('inbox')}>
            <Inbox data-icon="inline-start" aria-hidden="true" /><span>Inbox</span>{rows && view==='inbox' && <span className={styles.count}>{rows.length}</span>}
          </Button>
          <Button type="button" variant={view==='sent'?'secondary':'ghost'} aria-current={view==='sent'?'page':undefined} disabled={!!busy} onClick={()=>switchFolder('sent')}><Send data-icon="inline-start" aria-hidden="true"/>Terkirim</Button>
          <Button type="button" variant="ghost" disabled={!savedDraft || !!busy} onClick={() => openCompose()}><FilePenLine data-icon="inline-start" aria-hidden="true" /><span>Draft</span>{savedDraft && <span className={styles.count}>1</span>}</Button>
          <Button type="button" variant={view === "settings" ? "secondary" : "ghost"} aria-current={view === "settings" ? "page" : undefined} disabled={!!busy} onClick={() => navigate("settings")}><Settings2 data-icon="inline-start" aria-hidden="true" />Pengaturan akun</Button>
        </nav>
        <p className={styles.sidebarNote}>Draft disimpan selama halaman ini terbuka.</p>
      </aside>

      <div className={styles.content} aria-busy={!!busy}>
        {notice && <Alert className="mb-3" role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
        {error && !compose && <Alert className="mb-3" variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        {view === "settings" ? <AccountSettings address={address} configured={configured} port={port} /> : <>
          <div className={styles.toolbar}>
            <div className="flex min-w-0 items-center gap-2">
              {(message || reading) && <Button type="button" variant="ghost" size="icon" aria-label="Kembali ke inbox" disabled={!!busy} onClick={backToInbox}><ArrowLeft aria-hidden="true" /></Button>}
              <h2 ref={listHeading} tabIndex={-1} className={styles.heading}>{message || reading ? "Percakapan" : view==='sent'?'Terkirim':'Inbox'}</h2>
            </div>
            {!message && !reading && <div className="flex items-center gap-2">
              <span className={styles.summary} role="status">{rows ? `${visibleRows.length} dari ${rows.length} pesan` : "Inbox belum dimuat"}</span>
              <Button type="button" variant="ghost" size="icon" aria-label="Muat ulang inbox" disabled={!configured || !!busy} onClick={()=>openInbox()}><RefreshCw aria-hidden="true" /></Button>
            </div>}
          </div>

          {busy === "inbox" || reading ? <div className={styles.loading} role="status">{reading ? "Memuat pesan…" : "Memuat inbox…"}</div> : message ?
            <article ref={reader} tabIndex={-1} aria-label="Isi pesan" className={styles.reader}>
              <header className={styles.messageHeader}>
                <h3>{message.subject}</h3>
                <div className={styles.senderLine}><span className={styles.senderAvatar} aria-hidden="true">{(message.from || "?").trim().charAt(0).toUpperCase()}</span><div className="min-w-0"><p className={styles.sender}>{message.from || "—"}</p><p className={styles.date}>{showDate(message.date)}</p></div></div>
              </header>
              <div className={styles.messageText}>{message.text || "Pesan ini tidak memiliki pratinjau teks."}</div>
              {!!message.attachments?.length && <section className={styles.attachments} aria-label="Lampiran pesan">
                <h4>Lampiran ({message.attachments.length})</h4>
                <ul className={styles.attachmentList}>{message.attachments.map(file => <li key={file.id} className={styles.attachmentRow}>
                  <Paperclip aria-hidden="true" size={16}/><div className="min-w-0"><p className={styles.fileName}>{file.filename}</p><p className={styles.date}>{fileSize(file.size)}{file.downloadable === false ? " · Lebih dari 10 MB; unduh melalui webmail" : ""}</p></div>
                  <Button type="button" variant="outline" size="sm" aria-label={`Unduh ${file.filename}`} disabled={!!busy || file.downloadable === false} onClick={() => downloadAttachment(file)}><Download data-icon="inline-start" aria-hidden="true"/>Unduh</Button>
                </li>)}</ul>
              </section>}
              {message.partial && <p className={styles.partial}>Pratinjau sebagian isi pesan.</p>}
              <section aria-label="Riwayat percakapan" className={styles.history}>
                <h4>Riwayat percakapan ({(message.conversation?.length||0)+1} pesan)</h4>
                {message.historyNotice && <p className={styles.date}>{message.historyNotice}</p>}
                {!message.conversation?.length && !message.historyNotice && <p className={styles.date}>Belum ditemukan pesan lain yang terhubung di Inbox atau Terkirim.</p>}
                {message.conversation?.map(item=><details key={`${item.folder}:${item.id}`} className={styles.historyMessage}>
                  <summary><span className={styles.historySender}>{item.from||'—'}</span><span className={styles.date}>{showDate(item.date)} · {item.folder==='sent'?'Terkirim':'Inbox'}</span><span className={styles.historySubject}>{item.subject}</span></summary>
                  <p className={styles.date}>Kepada: {item.to||'—'}</p>
                  <div className={styles.messageText}>{item.text||'Pesan ini tidak memiliki pratinjau teks.'}</div>
                  {item.partial&&<p className={styles.date}>Pratinjau sebagian pesan.</p>}
                  <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={()=>showMessage(item.id,item.folder)}>Buka pesan lengkap & lampiran</Button>
                </details>)}
              </section>
              <div className={styles.replyActions}>
                <Button type="button" variant="outline" disabled={!!busy || !configured || savedDraft} onClick={() => prepareResponse()}><Reply data-icon="inline-start" aria-hidden="true" />Balas</Button>
                <Button type="button" variant="outline" disabled={!!busy || !configured || savedDraft} onClick={() => prepareResponse(true)}><Forward data-icon="inline-start" aria-hidden="true" />Teruskan</Button>
                {savedDraft && <p className={styles.date}>Selesaikan atau hapus draft yang ada sebelum membuat balasan.</p>}
              </div>
            </article> : visibleRows.length ? <div className={styles.messageList} aria-label="Daftar pesan">
              {visibleRows.map(row => <button key={row.id} type="button" className={styles.messageRow} disabled={!!busy} onClick={() => showMessage(row.id)}>
                <span className={styles.rowIcon}><Mail aria-hidden="true" size={16} /></span>
                <span className={styles.rowSender}>{row.from || "—"}</span><span className={styles.rowSubject}>{row.subject}</span>
                <time className={styles.rowDate}>{showDate(row.date)}</time>
              </button>)}
            </div> : <Empty className={styles.empty}>
              <EmptyHeader><EmptyMedia variant="icon">{searching && rows ? <Search aria-hidden="true" /> : <MailOpen aria-hidden="true" />}</EmptyMedia>
                <EmptyTitle>{!configured ? "Mailbox belum terhubung" : !rows ? "Inbox Anda, dalam satu tempat" : searching ? "Tidak ada pesan yang cocok" : "Inbox kosong"}</EmptyTitle>
                <EmptyDescription>{!configured ? "Periksa konfigurasi mailbox untuk membuka inbox." : !rows ? "Muat inbox untuk membaca pesan terbaru dari mailbox Anda." : searching ? "Pencarian berlaku untuk pengirim dan subjek pada pesan yang sudah dimuat." : "Belum ada pesan masuk pada mailbox ini."}</EmptyDescription>
              </EmptyHeader>
              {!configured ? <Button type="button" variant="outline" onClick={() => navigate("settings")}>Lihat pengaturan</Button> : !rows ? <Button type="button" variant="outline" onClick={()=>openInbox()}>Buka inbox</Button> : searching ? <Button type="button" variant="outline" onClick={() => setQuery("")}>Hapus pencarian</Button> : null}
            </Empty>}
          {rows && !message && !reading && <p className={styles.listFootnote}>Menampilkan maksimal 20 pesan terbaru. Pencarian hanya mencakup pesan yang dimuat.</p>}
        </>}
      </div>
    </div>

    <Dialog open={compose} onOpenChange={open => { if (!open && !lock.current) { setCompose(false); setError(""); } }}>
      <DialogContent showCloseButton={!busy} className={styles.composeDialog} onCloseAutoFocus={event => { event.preventDefault(); composeTrigger.current?.focus(); }}>
        <DialogHeader><DialogTitle>{review ? "Tinjau pengiriman" : "Pesan baru"}</DialogTitle><DialogDescription>{review ? `Periksa email sebelum mengirim ke ${draft.to}.` : `Dari ${address}`}</DialogDescription></DialogHeader>
        <form className={styles.composeForm} onSubmit={event => {
          event.preventDefault();
          if (lock.current) return;
          if (!draft.subject.trim() || draft.subject.length > 180 || !draft.text.trim() || draft.text.length > 12000) {
            setError("Subjek wajib diisi (maksimal 180 karakter) dan pesan wajib diisi (maksimal 12.000 karakter)."); return;
          }
          if (!review) { setReview(true); return; }
          run("send", async () => {
            validateAttachmentMetadata(attachments);
            const sent=await request("", draft, attachments);
            setNotice(sent.warning||"Email diterima oleh server SMTP dan disimpan di Terkirim."); setCompose(false); setDraft(blankDraft()); setAttachments([]); setDraftNote(""); setReview(false);
            if(message) {
              try {const updated=await request(`?message=${message.id}&folder=${message.folder||'inbox'}`);setMessage({...updated,id:message.id,folder:message.folder||'inbox'});}catch{setNotice((sent.warning||'Email sudah terkirim.')+' Muat ulang pesan untuk memperbarui riwayat.');}
            }
          });
        }}>
          <div className={styles.composeAttachmentToolbar}>
            <Button type="button" variant="outline" disabled={review || !!busy} onClick={() => fileInput.current?.click()}><Paperclip data-icon="inline-start" aria-hidden="true"/>Tambahkan lampiran</Button>
            <span className={styles.date}>{attachments.length ? `${attachments.length} file · ${fileSize(attachments.reduce((total,file)=>total+file.size,0))}` : 'Maks. 5 file · 5 MB/file · 10 MB total'}</span>
          </div>
          <FieldGroup className="gap-4">
            <Field><FieldLabel htmlFor="mail-to">Kepada</FieldLabel><Input id="mail-to" name="to" type="email" autoComplete="off" required maxLength={254} value={draft.to} readOnly={review} disabled={!!busy} onChange={event => setDraft({ ...draft, to: event.target.value })} /></Field>
            <Field data-invalid={draft.subject.length > 180 || undefined}><FieldLabel htmlFor="mail-subject">Subjek</FieldLabel><Input id="mail-subject" name="subject" required maxLength={180} aria-invalid={draft.subject.length > 180 || undefined} value={draft.subject} readOnly={review} disabled={!!busy} onChange={event => setDraft({ ...draft, subject: event.target.value })} /></Field>
            <Field data-invalid={draft.text.length > 12000 || undefined}><FieldLabel htmlFor="mail-text">Pesan</FieldLabel><Textarea id="mail-text" name="text" required maxLength={12000} rows={8} aria-invalid={draft.text.length > 12000 || undefined} value={draft.text} readOnly={review} disabled={!!busy} onChange={event => setDraft({ ...draft, text: event.target.value })} /></Field>
          </FieldGroup>
          <section className={styles.attachments} aria-label="Lampiran draft">
            <input ref={fileInput} type="file" multiple accept={ATTACHMENT_ACCEPT} aria-label="Pilih lampiran" className="sr-only" disabled={review || !!busy} onChange={addAttachments}/>
            <p className={styles.date}>Maksimal 5 file, 5 MB per file, 10 MB total. PDF, Office, TXT, CSV, gambar, atau ZIP.</p>
            {!!attachments.length && <ul className={styles.attachmentList}>{attachments.map((file,index) => <li key={index} className={styles.attachmentRow}>
              <Paperclip aria-hidden="true" size={16}/><div className="min-w-0"><p className={styles.fileName}>{file.name}</p><p className={styles.date}>{fileSize(file.size)}</p></div>
              {!review && <Button type="button" variant="ghost" size="icon" aria-label={`Hapus lampiran ${file.name}`} disabled={!!busy} onClick={() => setAttachments(attachments.filter((_,item) => item !== index))}><X aria-hidden="true"/></Button>}
            </li>)}</ul>}
            {draftNote && <p className={styles.date}>{draftNote}</p>}
          </section>
          {error && <Alert className="mt-4" variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
          <DialogFooter className="mt-5">
            <Button type="button" variant="ghost" size="icon" aria-label="Hapus draft" disabled={!!busy} onClick={() => { setDraft(blankDraft()); setAttachments([]); setDraftNote(""); setReview(false); setError(""); setCompose(false); }}><Trash2 aria-hidden="true" /></Button>
            <Button type="button" variant="outline" disabled={!!busy} onClick={() => { setError(""); if (review) setReview(false); else setCompose(false); }}>{review ? "Edit kembali" : "Simpan & tutup"}</Button>
            <Button type="submit" disabled={!!busy}><Send data-icon="inline-start" aria-hidden="true" />{busy ? "Mengirim…" : review ? "Kirim email" : "Tinjau pengiriman"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}

function AccountSettings({ address, configured, port }) {
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [saving,setSaving]=useState(false);
  const [passwordStatus,setPasswordStatus]=useState('');
  const [passwordError,setPasswordError]=useState('');
  const savingLock=useRef(false);
  const [saved,setSaved]=useState(false);
  return <div className={styles.settings}>
    <h2>Pengaturan akun</h2>
    <p className="text-muted-foreground">{configured ? "Pengaturan ini diambil dari konfigurasi server." : "Hubungkan mailbox dari konfigurasi server untuk mengaktifkan inbox dan pengiriman."}</p>
    <div className={styles.serverGrid}>{[
      ["Email masuk", "imap.hostinger.com", "993 · SSL/TLS"],
      ["Email keluar", "smtp.hostinger.com", port + (port === 587 ? " · STARTTLS" : " · SSL/TLS")]
    ].map(([name, host, connection]) => <section key={name} className={styles.server}>
      <h3>{name}</h3><dl><dt>Server</dt><dd>{host}</dd><dt>Port dan keamanan</dt><dd>{connection}</dd><dt>Username</dt><dd>{address}</dd></dl>
    </section>)}</div>
    <section className={styles.server} aria-label="Password mailbox">
      <h3>Password mailbox Hostinger</h3>
      <p className="mb-4 text-muted-foreground">{configured||saved?'Password sudah dikonfigurasi. Password tersimpan tidak ditampilkan.':'Password mailbox belum dikonfigurasi.'} Jika password di Hostinger berubah, masukkan password baru di sini agar ERP tetap bisa membaca dan mengirim email.</p>
      <form onSubmit={async event=>{
        event.preventDefault();if(savingLock.current)return;
        setPasswordError('');setPasswordStatus('');
        if(password!==confirmation){setPasswordError('Konfirmasi password belum sama.');return;}
        savingLock.current=true;setSaving(true);
        try {
          await request('?settings=1',{password});
          setPassword('');setConfirmation('');setSaved(true);
          setPasswordStatus('Password mailbox disimpan terenkripsi dan langsung digunakan ERP. Password di Hostinger tidak diubah. Koneksi belum diuji.');
        } catch(failure){setPasswordError(failure.message||'Password belum dapat disimpan.');}
        finally{savingLock.current=false;setSaving(false);}
      }}>
        <FieldGroup className="gap-4">
          <Field><FieldLabel htmlFor="mailbox-new-password">Password Hostinger baru</FieldLabel><Input id="mailbox-new-password" type="password" autoComplete="new-password" required maxLength={512} value={password} disabled={saving} onChange={event=>setPassword(event.target.value)}/></Field>
          <Field data-invalid={!!passwordError||undefined}><FieldLabel htmlFor="mailbox-confirm-password">Konfirmasi password</FieldLabel><Input id="mailbox-confirm-password" type="password" autoComplete="new-password" required maxLength={512} aria-invalid={!!passwordError||undefined} value={confirmation} disabled={saving} onChange={event=>setConfirmation(event.target.value)}/></Field>
        </FieldGroup>
        {passwordError&&<Alert variant="destructive" role="alert" className="mt-4"><AlertDescription>{passwordError}</AlertDescription></Alert>}
        {passwordStatus&&<Alert role="status" className="mt-4"><AlertDescription>{passwordStatus}</AlertDescription></Alert>}
        <Button type="submit" className="mt-4" disabled={saving}>{saving?'Menyimpan…':'Simpan password mailbox'}</Button>
      </form>
      <p className="mt-4 text-xs text-muted-foreground">Khusus superuser. Password login ERP terpisah. Formulir ini memperbarui koneksi ERP, bukan mengganti password akun di Hostinger.</p>
    </section>
    {!configured && <Alert><AlertDescription>Admin server perlu memeriksa konfigurasi mailbox agar inbox dan pengiriman tersedia.</AlertDescription></Alert>}
  </div>;
}
