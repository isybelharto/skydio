'use client';

import ProjectRecordEditor from './ProjectRecordEditor';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { FolderOpen, Plus, Search } from 'lucide-react';
import layout from './project-editor.module.css';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/table';
import {useEffect,useRef,useState} from 'react';
import {schema,filmServices,assetTypes} from '../lib/pm-production';
import styles from '../pages/erp.module.css';

const projectTabs=['Asset','Episode','Scene','Storyline','Video Generated','Keyframe','1 Minuted Final','Progress & QC','Timeline','Penugasan','Dokumen','Serah terima'];
export const projectDetails={
  finance:['Anggaran','Komitmen','Biaya aktual','Pembayaran','Pendanaan'],sales:['Korespondensi','Agreement & PO'],
  marketing:['Izin publikasi'],technology:['Kuota & GPU','Antrean render'],operations:['Persetujuan']
};
export default function ProjectWorkspace({account,section,items=[]}){
  const [project,setProject]=useState(''),[tab,setTab]=useState('Proyek'),[data,setData]=useState(null),[error,setError]=useState(''),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
  const [query,setQuery]=useState(''),[category,setCategory]=useState(Object.keys(assetTypes)[0]),[episode,setEpisode]=useState(''),[scene,setScene]=useState('');
  async function api(method,body,signal){
    const res=await fetch('/api/pm-production?project='+encodeURIComponent(project),{method,cache:'no-store',signal,headers:{Authorization:'Bearer '+await account.token(),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const value=await res.json();if(!res.ok)throw Error(value.error||'Permintaan gagal.');return value;
  }
  useEffect(()=>{
    const abort=new AbortController();setData(null);setError('');
    api('GET',null,abort.signal).then(v=>{if(!abort.signal.aborted)setData(v)}).catch(e=>{if(!abort.signal.aborted)setError(e.message)});
    return ()=>abort.abort();
  },[project,refresh]);
  const rows={...data?.rows};
  for(const kind of ['BOQ','Invoice']){
    rows[kind]=items.filter(r=>r.kind===kind&&(!r.project_id||r.project_id===project)).map(r=>({id:r.id,Nama:r.title,Status:r.status}));
  }
  function changeTab(next){setTab(next);setDraft(null);setQuery('');setError('')}
  function selectProject(id){setProject(id);setScene('');setEpisode('');changeTab(id?(projectDetails[section]?.[0]||'Asset'):'Proyek')}
  function label(kind,id){const item=rows[kind]?.find(r=>r.id===id);return item?.[schema[kind]?.fields[0][0]||'Nama']||id||'—'}
  function fieldChoices(type,row){
    if(Array.isArray(type))return type;
    if(type==='film')return filmServices[row['Kategori film']]||[];
    if(type==='subasset')return assetTypes[row.Kategori]||[];
    return null;
  }
  const editorTrigger = useRef(null);
  function edit(row={}){
    editorTrigger.current = document.activeElement;
    const defaults={};
    for(const [l,t] of schema[tab].fields){defaults[l]=fieldChoices(t,defaults)?.[0]??(t==='number'?0:t==='file'?null:'')}
    if(tab==='Asset'){defaults.Kategori=category;defaults.Subkategori=assetTypes[category][0]}
    setDraft({...defaults,...row});setError('');
  }
  function update(l,value){
    setDraft(prev=>{const next={...prev,[l]:value};
      if(l==='Kategori film')next['Jenis film']=filmServices[value]?.[0]||'';
      if(l==='Kategori'&&tab==='Asset')next.Subkategori=assetTypes[value]?.[0]||'';
      return next;
    });
  }
  async function save(e){
    e.preventDefault();setBusy(true);setError('');
    try{
      const record={...draft};
      for(const [l,t] of schema[tab].fields)if(t==='file'&&record[l] instanceof File){
        record[l]=await account.upload(record[l]);setDraft(prev=>({...prev,[l]:record[l]}));
      }
      const doc=['Proyek','Direktori','Dokumen'].includes(tab)?'studio':'production';
      await api('POST',{project,kind:tab,record,revision:data.revisions[doc]});
      setDraft(null);setRefresh(x=>x+1);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function saveShot(e,row){
    e.preventDefault();const fields=new FormData(e.currentTarget);
    setBusy(true);setError('');
    try{
      const revision=data.revisions.production;
      const payload={...row,Plot:fields.get('plot'),Prompt:fields.get('prompt')};
      const file=fields.get('video');
      const clip=file?.size?{Video:await account.upload(file),'Nama klip':file.name}:null;
      await api('POST',{project,kind:'Storyline',record:payload,revision,clip});
      setRefresh(v=>v+1);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const found=(rows[tab]||[]).filter(row=>{
    if(tab==='Asset'&&row.Kategori!==category)return false;
    if(tab==='Storyline'&&((scene&&row.Scene!==scene)||(episode&&!rows.Scene?.some(s=>s.id===row.Scene&&s.Episode===episode))))return false;
    return schema[tab].cols.some(l=>String(row[l]||'').toLowerCase().includes(query.toLowerCase()));
  });
  return <section className={layout.workspace}>
    {project&&<header className={styles.line}><button onClick={()=>selectProject('')}>← Daftar proyek</button><h2>{label('Proyek',project)}</h2></header>}
    <Tabs value={tab} onValueChange={changeTab}><TabsList className={layout.tabs} aria-label="Bagian proyek">{(project?(projectDetails[section]||projectTabs):(section?['Proyek']:['Proyek','Direktori'])).map(t=><TabsTrigger disabled={busy} key={t} value={t}>{t}</TabsTrigger>)}</TabsList></Tabs>
    {error&&!draft&&<p role="alert">{error} <button onClick={()=>setRefresh(x=>x+1)}>Muat ulang</button></p>}
    {!data?<p>{error?'Data belum tersedia.':'Memuat data proyek…'}</p>:<>
    {tab==='Asset'&&<div className={styles.tabs}>{Object.keys(assetTypes).map(k=><button aria-pressed={k===category} key={k} onClick={()=>setCategory(k)}>{k}</button>)}</div>}
    {tab==='Storyline'&&<div className={styles.line}><label>Episode <select value={episode} onChange={e=>{setEpisode(e.target.value);setScene('')}}><option value="">Semua episode</option>{rows.Episode.map(r=><option key={r.id} value={r.id}>{r.Episode}</option>)}</select></label><label>Scene <select value={scene} onChange={e=>setScene(e.target.value)}><option value="">Semua scene</option>{rows.Scene.filter(s=>!episode||s.Episode===episode).map(s=><option value={s.id} key={s.id}>{s['Kode scene']}</option>)}</select></label></div>}
    <div className={layout.toolbar}><label className={layout.search}><Search size={15} aria-hidden="true"/><Input type="search" aria-label={"Cari "+tab} placeholder={"Cari "+tab.toLowerCase()+"…"} value={query} onChange={e=>setQuery(e.target.value)}/></label>{(!section||project)&&<Button className={styles.primary} disabled={busy} onClick={()=>edit()}><Plus size={15}/>Tambah {tab}</Button>}</div>
        {tab==='Timeline'&&found.some(r=>r.Mulai&&r.Tenggat)&&<Timeline rows={found}/>}
    {tab==='Anggaran'&&<BudgetSummary rows={rows} project={project}/>}
    {tab==='Progress & QC'&&<div className={styles.metrics}>
      <div><small>Durasi lolos QC</small><b>{rows.Episode.filter(r=>r['Tanggal QC akhir']).reduce((n,r)=>n+Number(r['Durasi lolos QC']||0),0)} menit</b></div>
      <div><small>Episode lolos QC</small><b>{rows.Episode.filter(r=>r['Tanggal QC akhir']).length} / {rows.Episode.length}</b></div>
      <div><small>Aset disetujui</small><b>{rows.Asset.filter(r=>r['Asset lock']==='Approved').length} / {rows.Asset.length}</b></div>
    </div>}
    {tab==='Storyline'?<div className={styles.scroll}><Table><TableHeader><TableRow><TableHead>Plot</TableHead><TableHead>Prompt</TableHead><TableHead>Video Generation</TableHead></TableRow></TableHeader><TableBody>{found.map(row=>{
      const formId='shot-'+row.id,latest=rows['Video Generated'].filter(r=>r['Plot sumber']===row.id).sort((a,b)=>b.Versi-a.Versi)[0];
      return <TableRow key={row.id}><TableCell><small>{row['Kode plot']}</small><textarea form={formId} name="plot" aria-label="Plot" defaultValue={row.Plot}/></TableCell><TableCell><textarea form={formId} name="prompt" aria-label="Prompt" defaultValue={row.Prompt}/></TableCell><TableCell><form id={formId} onSubmit={e=>saveShot(e,row)}>
        {latest&&<small>Versi {latest.Versi} · {latest.QC}</small>}<input aria-label="Video generation" type="file" name="video" accept="video/*"/><button disabled={busy}>Simpan</button></form></TableCell></TableRow>
    })}</TableBody></Table></div>:<div className={styles.scroll}><Table><TableHeader><TableRow>{schema[tab].cols.map(l=><TableHead key={l}>{l}</TableHead>)}<TableHead>Aksi</TableHead></TableRow></TableHeader><TableBody>{found.map(row=><TableRow key={row.id}>{schema[tab].cols.map((l,i)=>{
      const type=schema[tab].fields.find(f=>f[0]===l)?.[1],v=row[l];
      return <TableCell key={l}>{tab==='Proyek'&&!i?<button onClick={()=>selectProject(row.id)}>{v}</button>:type?.[0]==='@'?label(type.slice(1),v):typeof v==='object'?v?.name||'—':v||'—'}</TableCell>
    })}<TableCell>{(!section||project)&&<button onClick={()=>edit(row)}>Edit</button>}</TableCell></TableRow>)}</TableBody></Table></div>}
    {!found.length&&<div className={layout.empty}><FolderOpen size={22} aria-hidden="true"/><strong>{query ? "Tidak ada hasil pencarian" : "Belum ada "+tab.toLowerCase()}</strong>{query&&<Button variant="link" onClick={()=>setQuery('')}>Hapus pencarian</Button>}</div>}
    {draft&&<ProjectRecordEditor tab={tab} fields={schema[tab].fields} draft={draft} update={update} busy={busy} error={error} save={save} close={()=>{setDraft(null);setError('')}} restoreFocus={editorTrigger.current}
      options={(name,type)=>{
        const choices=fieldChoices(type,draft);
        if(choices)return choices.map(value=>[value,value]);
        if(type?.[0]!=='@')return null;
        const kind=type.slice(1);
        return (rows[kind]||[]).filter(r=>name!=='BOQ disetujui'||r.Status==='Disetujui').map(r=>[r.id,label(kind,r.id)]);
      }} openMedia={async file=>{try{const {url}=await account.media(file.key,file.scope);window.open(url,'_blank','noopener')}catch(e){setError(e.message)}}}/>}</>}
  </section>
}



function Timeline({rows}){
  const valid=rows.filter(r=>r.Mulai&&r.Tenggat&&r.Tenggat>=r.Mulai).sort((a,b)=>a.Mulai.localeCompare(b.Mulai));
  if(!valid.length)return null;
  const day=86400000,start=Date.parse(valid[0].Mulai),end=Math.max(...valid.map(r=>Date.parse(r.Tenggat)))+day;
  return <figure><figcaption>Jadwal proyek · {valid[0].Mulai} hingga {new Date(end-day).toISOString().slice(0,10)}</figcaption>{valid.map(row=><div key={row.id}><small>{row.Milestone} · {row.Mulai} – {row.Tenggat}</small><div style={{height:10,background:'#e7eeeb',borderRadius:4}}><div style={{height:'100%',background:'#197863',borderRadius:4,marginLeft:(Date.parse(row.Mulai)-start)*100/(end-start)+'%',width:(Date.parse(row.Tenggat)-Date.parse(row.Mulai)+day)*100/(end-start)+'%'}}/></div></div>)}</figure>
}
function BudgetSummary({rows,project}){
  const baseline=new Map();
  for(const r of rows.Anggaran.filter(r=>r.Status==='Disetujui')){
    const old=baseline.get(r['Pos biaya']);
    if(!old||r['Versi baseline']>old['Versi baseline'])baseline.set(r['Pos biaya'],r);
  }
  const budget=[...baseline.values()],actual=rows['Biaya aktual'];
  const booked=actual.reduce((s,r)=>s+(r['Biaya dibukukan']||0),0);
  const open=rows.Komitmen.reduce((s,r)=>s+Math.max(0,r['Nilai komitmen']-actual.filter(a=>a['Komitmen terkait']===r.id).reduce((n,a)=>n+a['Biaya dibukukan'],0)),0);
  const estimate=booked+open+budget.reduce((s,r)=>s+(r['Estimasi sisa']||0),0);
  const contract=rows.Proyek.find(r=>r.id===project)?.['Nilai kontrak']||0;
  return <div className={styles.metrics}>{[['Baseline disetujui',budget.reduce((s,r)=>s+r.Tarif*r['Jumlah unit'],0)],['Biaya aktual',booked],['Estimasi laba',contract-estimate]].map(([label,value])=><div key={label}><small>{label}</small><b>{Number(value).toLocaleString('id-ID',{style:'currency',currency:'IDR'})}</b></div>)}</div>
}
