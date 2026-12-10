"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { skydioIpOptions } from "@/lib/erp/skydio-ip.mjs";
import { maxErpUploadBytes, uploadToCloudeka } from "@/lib/erp/cloudeka-upload.mjs";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Textarea } from "../ui/textarea";
import MarketingMediaPreview from "./MarketingMediaPreview";
import styles from "./MarketingRecords.module.css";

const statusOptions=["Prospek","Aktif","Nonaktif"];
const contentTypes={ip:"IP Skydio",video:"Video media sosial"};
const accepted={ip:".pdf,.doc,.docx,.pptx,.txt,.jpg,.jpeg,.png,.webp",video:".mp4,.mov,.webm"};

async function post(query,body) {
  const response=await fetch("/api/erp-marketing?"+query,{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(response.status===413)throw new Error("Berkas melebihi batas unggahan server.");
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error||"Penyimpanan gagal.");
  return data;
}

export default function MarketingRecords({rows:initialRows,kind,title,project,canWrite}) {
  const [rows,setRows]=useState(initialRows);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("");
  const [editor,setEditor]=useState(null);
  const [type,setType]=useState("ip");
  const [ipName,setIpName]=useState("Skydio");
  const [selectedIp,setSelectedIp]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [reserved,setReserved]=useState(false);
  const [progress,setProgress]=useState(null);
  const [page,setPage]=useState(1);
  const [galleryColumns,setGalleryColumns]=useState(6);
  const content=kind==="content";
  useEffect(()=>{
    if(!content)return;
    const updateColumns=()=>{
      const width=window.innerWidth;
      setGalleryColumns(width<=640?2:width<=840?3:width<=1100?4:6);
    };
    updateColumns();
    window.addEventListener("resize",updateColumns);
    return()=>window.removeEventListener("resize",updateColumns);
  },[content]);
  const visible=rows.filter(row=>(!filter||row.kind===filter)&&(!content||!selectedIp||(row.ip_name||"Skydio")===selectedIp)&&[row.name,row.company,row.email,row.title,row.file_name,row.ip_name]
    .some(value=>value?.toLocaleLowerCase("id-ID").includes(search.trim().toLocaleLowerCase("id-ID"))));
  const pageSize=galleryColumns*3;
  const pageCount=Math.max(1,Math.ceil(visible.length/pageSize));
  const currentPage=Math.min(page,pageCount);
  const pageRows=visible.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const pageWindowSize=Math.min(5,pageCount);
  const pageWindowStart=Math.max(1,Math.min(currentPage-2,pageCount-pageWindowSize+1));
  const pageNumbers=Array.from({length:pageWindowSize},(_,index)=>pageWindowStart+index);

  function open(row) {
    setNotice("");setError("");setType("ip");setIpName(selectedIp||"Skydio");setReserved(false);
    setEditor({row,id:row?.id??crypto.randomUUID()});
  }

  async function submit(event) {
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    const query=new URLSearchParams({kind});
    if(project)query.set("project",project);
    const file=fields.file;
    if(content&&(!file?.size||file.size>maxErpUploadBytes)){
      setError("Pilih file berukuran maksimal 1 GB.");return;
    }
    setError("");setBusy(true);setProgress(null);
    try {
      let saved;
      if(content){
        saved=await post(query,{id:editor.id,kind:type,ip_name:ipName,title:fields.title,description:fields.description,
          file_name:file.name,file_size:file.size});
        setReserved(true);
        if(!saved.ready){
          const ticket=await post(new URLSearchParams({startUpload:saved.id}),{});
          if(ticket.completed) saved=ticket.completed;
          else {
            setProgress(0);
            const finish=()=>post(new URLSearchParams({finishUpload:saved.id}),{});
            try {
              await uploadToCloudeka(file,ticket,ratio=>setProgress(Math.min(99,Math.round(ratio*100))));
            } catch(uploadError) {
              // The final chunk can arrive even when its response is lost.
              saved=await finish().catch(()=>{throw uploadError;});
            }
            if(!saved.ready)saved=await finish();
          }
        }
      } else saved=await post(query,{...fields,id:editor.id});
      setRows(current=>{
        const next=[saved,...current.filter(row=>row.id!==saved.id)];
        return (content?next:next.sort((a,b)=>a.name.localeCompare(b.name,"id"))).slice(0,200);
      });
      setEditor(null);setSearch("");setFilter("");setSelectedIp("");setPage(1);setNotice(content?"Konten tersimpan.":"Data tersimpan.");
    } catch(error) {
      setError(error.message||"Penyimpanan gagal.");
    } finally {setBusy(false);}
  }

  const headings=content?["Pratinjau","Judul","Jenis","File"]:["Nama","Perusahaan","Email","Telepon","Status"];
  return <section className={content?styles.workspace:undefined}>
    <div className="flex flex-wrap items-center gap-2">
      <Input className="max-w-xs" type="search" aria-label={"Cari "+title} placeholder={"Cari "+title.toLowerCase()+"…"}
        value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/>
      {content&&<NativeSelect value={filter} aria-label="Jenis konten" onChange={event=>{setFilter(event.target.value);setPage(1);}}>
        <option value="">Semua jenis</option>{Object.entries(contentTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </NativeSelect>}
      {canWrite&&<Button className="ml-auto" type="button" onClick={()=>open()}><Plus aria-hidden="true"/>{content?"Unggah konten":"Tambah "+title}</Button>}
    </div>
    {notice&&<p role="status" className="mt-3">{notice}</p>}
    {content?<div className={styles.layout}>
      <div className={styles.galleryMain}>
        <div className={styles.galleryHeading}><div><h2>{selectedIp||"Semua konten"}</h2><p>{selectedIp?"Koleksi konten "+selectedIp:"Video dan aset untuk seluruh IP Skydio"}</p></div><span role="status">{visible.length} konten</span></div>
        {visible.length?<div className={styles.gallery} aria-label="Galeri konten">
          {pageRows.map(row=><article key={row.id} className={styles.card}>
            <MarketingMediaPreview row={row} variant="gallery"/>
            <div className={styles.cardBody}>
              <span className={styles.ipLabel}>{row.ip_name||"Skydio"}</span>
              <button type="button" className={styles.cardTitle} onClick={()=>open(row)}>{row.title}</button>
              <p className={styles.cardKind}>{contentTypes[row.kind]}</p>
              <div className={styles.cardMeta}><time dateTime={row.created_at}>{row.created_at&&Number.isFinite(Date.parse(row.created_at))?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"Asia/Jakarta"}).format(new Date(row.created_at)):"—"}</time><span>{row.file_size?Math.max(1,Math.round(row.file_size/1024/1024))+" MB":""}</span></div>
              <div className={styles.cardActions}><Button type="button" variant="ghost" size="sm" onClick={()=>open(row)}>Detail</Button><Button asChild variant="ghost" size="icon-sm"><a href={"/api/erp-marketing?file="+encodeURIComponent(row.id)} aria-label={"Unduh "+row.file_name}><Download aria-hidden="true"/></a></Button></div>
            </div>
          </article>)}
        </div>:<div className={styles.empty}><h3>{search||filter?"Tidak ada konten yang cocok":"Belum ada konten"}</h3><p>{selectedIp?"Konten untuk "+selectedIp+" akan tampil di sini.":"Unggah video atau aset IP untuk memulai koleksi."}</p>{canWrite&&<Button type="button" variant="outline" onClick={()=>open()}>Unggah konten</Button>}</div>}
        {pageCount>1&&<nav className={styles.pagination} aria-label="Halaman galeri konten">
          <span className={styles.paginationSummary}>Menampilkan {(currentPage-1)*pageSize+1}–{Math.min(currentPage*pageSize,visible.length)} dari {visible.length} konten</span>
          <div className={styles.paginationControls}>
            <Button type="button" size="sm" variant="outline" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>
              <ChevronLeft aria-hidden="true"/>Sebelumnya
            </Button>
            {pageNumbers.map(number=><Button key={number} type="button" size="sm" variant={currentPage===number?"secondary":"outline"}
              aria-label={"Halaman "+number} aria-current={currentPage===number?"page":undefined} onClick={()=>setPage(number)}>{number}</Button>)}
            <Button type="button" size="sm" variant="outline" disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}>
              Berikutnya<ChevronRight aria-hidden="true"/>
            </Button>
          </div>
        </nav>}
      </div>
      <aside className={styles.ipPanel} aria-label="IP Skydio">
        <h3>IP Skydio</h3><p>Pilih koleksi konten</p>
        <nav aria-label="Filter IP Skydio">
          <Button type="button" variant={!selectedIp?"secondary":"ghost"} aria-pressed={!selectedIp} onClick={()=>{setSelectedIp("");setPage(1);}}>Semua IP<span>{rows.length}</span></Button>
          {skydioIpOptions.map(name=><Button key={name} type="button" variant={selectedIp===name?"secondary":"ghost"} aria-pressed={selectedIp===name} onClick={()=>{setSelectedIp(name);setPage(1);}}>{name}<span>{rows.filter(row=>(row.ip_name||"Skydio")===name).length}</span></Button>)}
        </nav>
      </aside>
    </div>:visible.length?<Table className="mt-3">
      <TableHeader><TableRow>{headings.map(heading=><TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{visible.map(row=><TableRow key={row.id}>
        {content&&<TableCell><MarketingMediaPreview row={row}/></TableCell>}
        <TableCell><button type="button" className="text-left font-semibold hover:underline" onClick={()=>open(row)}>{row.title||row.name}</button></TableCell>
        {content?<><TableCell><Badge variant="secondary">{contentTypes[row.kind]}</Badge>
          {row.ip_name&&<span className="mt-1 block text-xs text-muted-foreground">{row.ip_name}</span>}
        </TableCell>
          <TableCell><Button asChild variant="outline" size="sm">
            <a href={"/api/erp-marketing?file="+encodeURIComponent(row.id)} aria-label={"Unduh "+row.file_name}>
              <Download aria-hidden="true"/><span className="max-w-40 truncate">{row.file_name}</span>
            </a>
          </Button></TableCell></>:<>
          <TableCell>{row.company||"—"}</TableCell><TableCell>{row.email||"—"}</TableCell><TableCell>{row.phone||"—"}</TableCell>
          <TableCell><Badge variant="secondary">{row.status}</Badge></TableCell>
        </>}
      </TableRow>)}</TableBody>
    </Table>:<p className="module-empty">{search||filter?"Tidak ada hasil.":"Belum ada data."}</p>}
    {editor&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setEditor(null);}}><DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>{editor.row?"Detail "+title:content?"Unggah konten":"Tambah "+title}</DialogTitle>
        <DialogDescription>{editor.row?(editor.row.title||editor.row.name):content?"Simpan file IP atau video ke arsip.":"Isi data yang ingin disimpan."}</DialogDescription></DialogHeader>
      {editor.row?<><div>{content&&<MarketingMediaPreview row={editor.row}/>}</div><dl className="grid gap-3 text-sm">
        {(content?[["Jenis",contentTypes[editor.row.kind]],["IP Skydio",editor.row.ip_name||"Skydio"],["Deskripsi",editor.row.description],["File",editor.row.file_name]]:
          [["Perusahaan",editor.row.company],[kind==="customer"?"Penanggung jawab":"Jabatan",editor.row.role],["Email",editor.row.email],["Telepon",editor.row.phone],
            ["Status",editor.row.status],["Alamat",editor.row.address],["Catatan",editor.row.notes]]).map(([label,value])=><div key={label}>
          <dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{value||"—"}</dd></div>)}
      </dl></>:<form onSubmit={submit} className="grid gap-4">
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          {content?<>
            <label className="grid gap-1.5 sm:col-span-2">Judul<Input name="title" maxLength={180} required readOnly={reserved}/></label>
            <label className="grid gap-1.5">Jenis konten<NativeSelect disabled={reserved} value={type} onChange={event=>{setType(event.target.value);}}>
              {Object.entries(contentTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </NativeSelect></label>
            <label className="grid gap-1.5">File<Input key={type} name="file" type="file" accept={accepted[type]} required
              onChange={()=>{if(reserved){setEditor({...editor,id:crypto.randomUUID()});setReserved(false);}}}/>
              <span className="text-xs text-muted-foreground">Maksimal 1 GB per file.</span>
            </label>
            {<label className="grid gap-1.5 sm:col-span-2">Pilih IP
              <NativeSelect required disabled={reserved} value={ipName} onChange={event=>setIpName(event.target.value)}>
                <option value="" disabled>Pilih IP Skydio</option>
                {skydioIpOptions.map(name=><option key={name}>{name}</option>)}
              </NativeSelect>
            </label>}
            <label className="grid gap-1.5 sm:col-span-2">Deskripsi<Textarea name="description" maxLength={2000} readOnly={reserved}/></label>
          </>:<>
            <label className="grid gap-1.5">{kind==="customer"?"Nama pelanggan":"Nama lengkap"}<Input name="name" maxLength={180} required/></label>
            <label className="grid gap-1.5">Perusahaan<Input name="company" maxLength={180}/></label>
            <label className="grid gap-1.5">{kind==="customer"?"Penanggung jawab":"Jabatan"}<Input name="role" maxLength={100}/></label>
            <label className="grid gap-1.5">Email<Input name="email" type="email" maxLength={254}/></label>
            <label className="grid gap-1.5">Telepon / WhatsApp<Input name="phone" type="tel" maxLength={50}/></label>
            <label className="grid gap-1.5">Status<NativeSelect name="status">{statusOptions.map(value=><option key={value}>{value}</option>)}</NativeSelect></label>
            <label className="grid gap-1.5 sm:col-span-2">Alamat<Textarea name="address" maxLength={1000}/></label>
            <label className="grid gap-1.5 sm:col-span-2">Catatan<Textarea name="notes" maxLength={2000}/></label>
          </>}
        </fieldset>
        {busy&&progress!==null&&<div className="grid gap-1">
          <progress className="w-full" aria-label="Progres unggahan" value={progress} max={100}/>
          <span className="text-xs text-muted-foreground">{progress}%</span>
        </div>}
        {error&&<p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter><Button variant="outline" type="button" disabled={busy} onClick={()=>setEditor(null)}>Batal</Button>
          <Button disabled={busy}>{busy?(content?"Mengunggah…":"Menyimpan…"):content?"Unggah":"Simpan"}</Button></DialogFooter>
      </form>}
    </DialogContent></Dialog>}
  </section>;
}
