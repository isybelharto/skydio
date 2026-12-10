'use client';
import Link from 'next/link';
import { pmPath, readPmRoute } from '../lib/pm-routes';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/table';
import PmNavigation from './PmNavigation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import TeamWorkspace from './TeamWorkspace';
import ProjectWorkspace, { projectDetails } from './ProjectWorkspace';
import QuotationMail from '../components/QuotationMail';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, CircleUserRound, FileText, Flag, Receipt, FolderOpen, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { balance, dateToday, invoiceState, modules, rupiah } from '../lib/erp-model';
import styles from '../pages/erp.module.css';

const studio = '/studio/index.html';
const studioHref = view => studio + '#' + view;
function StudioLink({view,children}) {return <a target="_top" href={studioHref(view)}>{children} <ArrowUpRight size={13}/></a>;}
const date = value => value ? new Date(value+'T12:00:00Z').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}) : '—';
function sum(rows,field){return rows.reduce((n,r)=>n+Number(r[field] || 0),0);}
const blank={title:'',party:'',project_id:'',due_date:'',amount:0,paid:0,notes:''};

function Modal({title,close,children}){
  const ref=useRef();
  useEffect(()=>{ref.current.showModal();},[]);
  return <dialog ref={ref} className={styles.modal} onCancel={e=>{e.preventDefault();close();}}>
    <header><h2>{title}</h2><Button variant="ghost" size="icon" onClick={close} aria-label="Tutup"><X size={16}/></Button></header>{children}</dialog>;
}

function Records({rows,open,empty='Belum ada catatan.',money=false}){
  const [page,setPage]=useState(1);
  const last=Math.max(1,Math.ceil(rows.length/12)), current=Math.min(page,last);
  return <><div className={styles.scroll}><Table><TableHeader><TableRow><TableHead>Nama / referensi</TableHead><TableHead>Status</TableHead><TableHead>Tenggat</TableHead>{money&&<TableHead>Nilai</TableHead>}</TableRow></TableHeader>
    <TableBody>{rows.slice((current-1)*12,current*12).map(r=><TableRow key={r.id}><TableCell><button className={styles.rowLink} onClick={()=>open(r)}>{r.title}</button><small>{r.party || r.kind}</small></TableCell><TableCell><Badge variant="secondary" className={styles.tag} data-state={r.kind==='Invoice'?invoiceState(r):r.status}>{r.kind==='Invoice'?invoiceState(r):r.status}</Badge></TableCell><TableCell>{date(r.due_date)}</TableCell>{money&&<TableCell>{rupiah(r.kind==='Invoice'?balance(r):r.amount)}</TableCell>}</TableRow>)}</TableBody></Table></div>
    {!rows.length&&<p className={styles.empty}>{empty}</p>}{rows.length>12&&<footer><button disabled={current===1} onClick={()=>setPage(current-1)}>Sebelumnya</button> {current} / {last} <button disabled={current===last} onClick={()=>setPage(current+1)}>Berikutnya</button></footer>}</>;
}

function Summary({data,items,open,switchTo}){
  const [filter,setFilter]=useState('Semua');
  const [projectId,setProjectId]=useState('');
  const scoped=projectId?items.filter(r=>r.project_id===projectId):items;
  const units=projectId?data.units.filter(u=>u.scope===projectId):data.units;
  const decisions=scoped.filter(r=>r.module==='operations'&&r.status!=='Selesai');
  const invoices=scoped.filter(r=>r.kind==='Invoice' && r.status==='Terbit');
  const received=sum(invoices,'paid'), unpaid=invoices.reduce((s,r)=>s+balance(r),0);
  const overdue=invoices.filter(r=>invoiceState(r)==='Lewat tempo').reduce((s,r)=>s+balance(r),0);
  const locked=units.filter(u=>u.lockDate);
  const projects=projectId?data.projects.filter(p=>p.id===projectId):data.projects;
  const expenses=scoped.filter(r=>r.kind==='Biaya' && r.status==='Terbit');
  const months=Array.from({length:6},(_,i)=>{const d=new Date(dateToday()+'T12:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-5+i); const month=d.toISOString().slice(0,7);return {label:d.toLocaleDateString('id-ID',{month:'short'}),amount:sum(expenses.filter(e=>e.created_at.startsWith(month)),'amount')};});
  const max=Math.max(1,...months.map(m=>m.amount));
  return <div className={styles.overview}>
    <label className={styles.projectFilter}>Proyek <select value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">Semua proyek</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <div className={styles.summaryCards}>
      <div className={styles.portfolio}><button onClick={()=>switchTo('project')}><small>Portofolio studio</small><b>{projects.length}</b>Proyek tercatat ↗</button>
        <div className={styles.mini}><div><Receipt size={22}/><b>{invoices.filter(r=>invoiceState(r)==='Lewat tempo').length}</b><small>Invoice lewat tempo</small></div>
        <div><Flag size={22}/><b>{decisions.length}</b><small>Agenda terbuka</small></div></div>
      </div>
      <section><h2>Durasi lolos QC</h2><div className={styles.qcBody}><div className={styles.donut} style={{'--qc':(units.length?locked.length/units.length*100:0)+'%'}}><div><b>{sum(locked,'runtime')}</b><small>menit</small></div></div><div><b>{locked.length} unit lolos</b><small>dari {units.length} unit produksi</small></div></div><footer><StudioLink view="progress">Telusuri unit</StudioLink></footer></section>
      <section><h2>Piutang proyek</h2><small>Sisa tagihan setelah pembayaran</small><strong className={styles.amount}>{rupiah(unpaid)}</strong><footer><small>Lewat tempo</small><b>{rupiah(overdue)}</b><button onClick={()=>switchTo('finance')}>Lihat invoice</button></footer></section>
    </div>
    <section><h2>Agenda keputusan</h2><Records rows={decisions} open={open} empty="Belum ada keputusan atau risiko terbuka."/></section>
    <div className={styles.spread}><div>
    <section><div className={styles.line}><h2>Biaya produksi</h2><button onClick={()=>switchTo('finance')}>Buka Finance ↗</button></div><small>Biaya terbit menurut bulan pencatatan</small>
      <div className={styles.chart}>{months.map((m,i)=><div key={i}><strong>{rupiah(m.amount)}</strong><i style={{height:(m.amount/max*84+2)+'px'}}/><small>{m.label}</small></div>)}</div></section>
    </div>
    <section><div className={styles.line}><h2>Invoice klien</h2><FileText size={17}/></div><div className={styles.metrics}>{[['Diterima',received],['Belum jatuh tempo',unpaid-overdue],['Lewat tempo',overdue]].map(([k,v])=><div key={k}><small>{k}</small><b>{rupiah(v)}</b></div>)}</div>
    <div className={styles.meter} aria-label="Proporsi nilai invoice">{[received,unpaid-overdue,overdue].map((v,i)=><i key={i} style={{width:(v/(received+unpaid||1)*100)+'%',background:['#19875b','#b7cb79','#c7654d'][i]}}/>)}</div>
    <div className={styles.tabs}>{['Semua','Terbuka','Lewat tempo','Lunas'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    <Records money rows={invoices.filter(r=>filter==='Semua'||invoiceState(r)===filter)} open={open} empty="Belum ada invoice terbit pada pilihan ini."/>
    <button className={styles.textButton} onClick={()=>switchTo('finance')}>Kelola invoice di Finance →</button></section></div></div>;
}

export default function ErpWorkspace({ account, route, goTo }){
  const [data,setData]=useState(null),[module,setModule]=useState(route?.key || 'operations'),[tab,setTab]=useState(route?.subpage || 'ringkasan');
  const [search,setSearch]=useState(''),[scope,setScope]=useState(''),[draft,setDraft]=useState(null),[grant,setGrant]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState('');
  async function api(method='GET',body){
    const token=await (account || window.parent.skydioERP).token();
    const result=await fetch('/api/erp',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body && JSON.stringify(body)});
    const response=await result.json();
    if(!result.ok) throw new Error(response.error||'Permintaan gagal.');
    return response;
  }
  async function openWebsite(){
    setBusy(true);setError('');
    try {
      const href=data.website;
      if(!href.startsWith('/')||href.startsWith('//')){window.location.assign(new URL('/admin/landing',href));return}
      const response=await fetch('/api/landing-admin?session=pm',{method:'POST',headers:{Authorization:'Bearer '+await account.token()}});
      if(!response.ok)throw Error('Sesi editor tidak dapat dibuka. Periksa izin admin.');
      window.location.assign('/admin/landing');
    } catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function reload(){
    setError('');
    const next=await api();
    if(account){
      const keys=Object.keys(modules).filter(k=>next.ceo||next.grants.some(g=>g.module===k));
      if(!route && readPmRoute([location.hash.slice(1).toLowerCase()]))return;
      if(keys.length && (!keys.includes(route?.key) || (route?.key==='operations'&&route.subpage&&!next.ceo))){
        goTo(keys.includes(route?.key)?route.key:keys[0], '', true);
        return;
      }
    }
    setData(next);setLoaded(new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'}));
    if(!next.ceo) setModule(old=>next.grants.some(g=>g.module===old)?old:next.grants[0]?.module);
  }
  useEffect(()=>{if(!account && (window.parent===window || !window.parent.skydioERP)){window.location.replace(studioHref('erp'));return;}
    reload().catch(e=>setError(e.message));},[]);
  function navigate(key,subpage=''){if(account){goTo(key,subpage);return;}setModule(key);setTab(subpage||'ringkasan');setSearch('');setScope('');setError('');}
  async function mutate(method,body){
    setBusy(true);setError('');
    try{await api(method,body);setDraft(null);setGrant(false);await reload();}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const allowed=Object.keys(modules).filter(k=>data?.ceo || data?.grants.some(g=>g.module===k));
  const area=modules[module] || {};
  const items=data?.items || [];
  const scopes=data?.ceo?data.projects.map(p=>({id:p.id,name:p.name})):Array.from(new Set(data?.grants.filter(g=>g.module===module).map(g=>g.project_id).filter(Boolean))).map(id=>({id,name:id}));
  const canEdit=(key,id)=>data?.ceo || data?.grants.some(g=>g.module===key && g.can_edit && (!g.project_id || g.project_id===id));
  const initialScope=scope || (data?.ceo?'':data?.grants.find(g=>g.module===module && g.can_edit)?.project_id || '');
  function create(){setDraft({...blank,project_id:initialScope,module,kind:(module==='marketing'&&route?.subpage)||area.kinds[0],status:area.statuses[0]});}
  const found=items.filter(r=>r.module===module && (module!=='marketing'||!route?.subpage||r.kind===route.subpage) && (!scope||r.project_id===scope) && (r.title+' '+r.party+' '+r.status+' '+r.kind).toLowerCase().includes(search.toLowerCase()));
  const editField=(k,v)=>setDraft(d=>({...d,[k]:v}));
  function changeLines(lines){setDraft(d=>({...d,lines,amount:lines.reduce((total,line)=>total+Math.round(line.price*line.qty*100)/100,0)}));}
  const field=(label,key,type='text')=><label>{label}<Input type={type} required={key==='title'} maxLength={key==='title'?180:undefined} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={draft[key]??''} onChange={e=>editField(key,e.target.value)}/></label>;
  return <main className={styles.app+' '+(account?styles.connected:'')}>
    <PmNavigation allowed={allowed} active={module} navigate={navigate} settings={account&&data?.ceo} inSettings={module==="operations"&&tab==="hak akses"} openSettings={()=>navigate("operations","hak akses")} account={account} user={data?.username} loaded={loaded} refresh={()=>reload().catch(e=>setError(e.message))}/>
    {error&&!draft&&!grant&&<p role="alert" className={styles.alert}>{error} <StudioLink view="dashboard">Kembali ke Studio</StudioLink></p>}
    {!data?<div className={styles.loading}>{error?'Ruang kerja belum tersedia.':'Memuat ruang kerja…'}</div>:<article className={styles.page}><p className={styles.crumb}>Ruang kerja / {module==="operations"?"Dashboard":area.label}{module==="operations"&&data.ceo?" / "+tab:""}</p><div className={styles.pageTitle}><div><h1>{module==='operations'&&data.ceo?'Dashboard CEO':area.label}</h1>{module==="operations"&&data.ceo&&<p>Ringkasan produksi, keuangan, dan keputusan studio.</p>}</div>
      {area.kinds && canEdit(module,initialScope)&&<Button className={styles.primary} onClick={create}><Plus size={15}/> Tambah {module==='operations'?'agenda':'catatan'}</Button>}</div>
    {account&&module==='marketing'&&<nav className={styles.tabs} aria-label="Bagian Marketing">{['Semua',...modules.marketing.kinds].map(name=><Button key={name} asChild variant={(route?.subpage||'Semua')===name?'secondary':'ghost'}><Link href={pmPath('marketing',name==='Semua'?'':name)} aria-current={(route?.subpage||'Semua')===name?'page':undefined}>{name}</Link></Button>)}</nav>}
    {module==='operations'&&data.ceo&&<><div className={styles.tabs}>{['ringkasan','agenda','hak akses'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>navigate("operations",t==="ringkasan"?"":t)}>{t}</button>)}</div>
      {tab==='ringkasan'&&<Summary data={data} items={items} open={setDraft} switchTo={navigate}/>}
      {tab==='hak akses'&&account&&data.ceo&&<TeamWorkspace key="accounts" manageAccounts data={data} account={account} api={api} reload={reload}/>}{tab==='hak akses'&&data.history.length>0&&<section><details><summary>Riwayat perubahan akses</summary><ul>{data.history.map((h,i)=>{const g=h.current_grant || h.previous_grant;return <li key={i}>{new Date(h.recorded_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB · {h.action==='DELETE'?'Dicabut':'Diberikan / diubah'} · {data.team.find(m=>m.id===g.member_id)?.name || g.member_id} · {modules[g.module]?.label}</li>;})}</ul></details></section>}{tab==='hak akses'&&<section><div className={styles.line}><h2>Akses anggota per modul</h2><button onClick={()=>setGrant(true)}><ShieldCheck size={14}/> Beri akses</button></div><div className={styles.scroll}><Table><TableHeader><TableRow>{['Anggota','Modul','Proyek','Hak','Akhir akses',''].map(k=><TableHead key={k}>{k}</TableHead>)}</TableRow></TableHeader><TableBody>{data.grants.map(g=><TableRow key={g.id}><TableCell>{data.team.find(m=>m.id===g.member_id)?.name || g.member_id}</TableCell><TableCell>{modules[g.module]?.label}</TableCell><TableCell>{data.projects.find(p=>p.id===g.project_id)?.name || g.project_id || 'Semua'}</TableCell><TableCell>{g.can_edit?'Baca & edit':'Baca'}</TableCell><TableCell>{date(g.expires_on)}</TableCell><TableCell><button disabled={busy} onClick={()=>{if(confirm('Cabut akses anggota ini?'))mutate('DELETE',{resource:'grant',id:g.id});}}>Cabut</button></TableCell></TableRow>)}</TableBody></Table></div>{!data.grants.length&&<p className={styles.empty}>Belum ada delegasi modul.</p>}</section>}</>}
    {account&&data.ceo&&projectDetails[module]&&<details key={module}><summary>Perincian per proyek</summary><ProjectWorkspace section={module} items={items} account={account}/></details>}
    {area.kinds && (module!=='operations'||!data.ceo||tab==='agenda')&&<section><div className={styles.line}><label className={styles.search}><Search size={15}/><input placeholder="Cari nama, pihak, atau status" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Filter proyek" value={scope} onChange={e=>setScope(e.target.value)}><option value="">Semua proyek</option>{scopes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <>{module==='finance'&&<div className={styles.metrics}>{[['Anggaran terbit','Anggaran'],['Biaya aktual','Biaya'],['Invoice terbit','Invoice']].map(([label,kind])=><div key={kind}><small>{label}</small><b>{rupiah(sum(found.filter(r=>r.kind===kind&&r.status==='Terbit'),'amount'))}</b></div>)}</div>}{module==='finance'&&scope&&data.ceo&&<p>Nilai kontrak {rupiah(data.projects.find(p=>p.id===scope)?.value)} · Sisa anggaran {rupiah(sum(found.filter(r=>r.kind==='Anggaran'&&r.status==='Terbit'),'amount')-sum(found.filter(r=>r.kind==='Biaya'&&r.status==='Terbit'),'amount'))}</p>}</><Records rows={found} money={['sales','finance','technology'].includes(module)} open={setDraft}/>{module==='technology'&&data.ceo&&<StudioLink view="finance">Pemakaian compute Studio</StudioLink>}</section>}
    {module==='project'&&account&&<ProjectWorkspace account={account}/>}
    {module==='project'&&!account&&<section><div className={styles.line}><h2>Proyek klien</h2><StudioLink view="project">Kelola proyek</StudioLink></div><div className={styles.scroll}><Table><TableHeader><TableRow><TableHead>Proyek</TableHead><TableHead>Klien</TableHead><TableHead>Nilai kontrak</TableHead><TableHead>Tenggat</TableHead></TableRow></TableHeader><TableBody>{data.projects.map(p=><TableRow key={p.id}><TableCell><StudioLink view={'project/'+p.id+'/dashboard'}>{p.name}</StudioLink></TableCell><TableCell>{p.client}</TableCell><TableCell>{rupiah(p.value)}</TableCell><TableCell>{date(p.end)}</TableCell></TableRow>)}</TableBody></Table></div>{!data.projects.length&&<p className={styles.empty}>Belum ada proyek klien.</p>}<StudioLink view="clients">Direktori klien</StudioLink></section>}
    {module==='hr'&&account&&<TeamWorkspace data={data} account={account} api={api} reload={reload}/>}
    {module==='hr'&&!account&&<section><div className={styles.line}><h2>Anggota tim</h2><StudioLink view="team">Kelola tim & sesi</StudioLink></div><div className={styles.scroll}><Table><TableHeader><TableRow><TableHead>Nama</TableHead><TableHead>Job desk</TableHead><TableHead>Durasi kontrak</TableHead></TableRow></TableHeader><TableBody>{data.team.map(t=><TableRow key={t.id}><TableCell>{t.name}</TableCell><TableCell>{t.job}</TableCell><TableCell>{t.contract}</TableCell></TableRow>)}</TableBody></Table></div>{!data.team.length&&<p className={styles.empty}>Belum ada anggota tim.</p>}</section>}
    {module==='website'&&<section><FolderOpen size={24}/><h2>Konten skydio.id</h2><p>Beranda, Portofolio, Model Bisnis, Harga, dan FAQ.</p>{account?<button disabled={busy} onClick={openWebsite}>Buka editor website ↗</button>:<a target="_top" href={data.website.startsWith('/')?data.website:new URL('/admin/landing',data.website).href}>Buka editor website <ArrowUpRight size={15}/></a>}</section>}
    </article>}
    {draft&&<Modal title={draft.id?draft.title:'Tambah catatan'} close={()=>{if(!busy){setDraft(null);setError('');}}}><form onSubmit={e=>{e.preventDefault();mutate(draft.id?'PATCH':'POST',{...draft,due_date:draft.due_date||null});}}><fieldset disabled={busy||!canEdit(draft.module,draft.project_id)}>
      {field('Judul / nomor referensi','title')}<div className={styles.pair}><label>Jenis<select disabled={!!draft.id} value={draft.kind} onChange={e=>editField('kind',e.target.value)}>{modules[draft.module].kinds.map(k=><option key={k}>{k}</option>)}</select></label><label>Status<select value={draft.status} onChange={e=>editField('status',e.target.value)}>{modules[draft.module].statuses.map(s=><option key={s}>{s}</option>)}</select></label></div>
      {field('Klien, vendor atau PIC','party')}<div className={styles.pair}><label>Proyek<select disabled={!!draft.id} value={draft.project_id} onChange={e=>editField('project_id',e.target.value)}><option value="">Lintas proyek</option>{scopes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{draft.project_id&&!scopes.some(p=>p.id===draft.project_id)&&<option>{draft.project_id}</option>}</select></label>{field('Tenggat','due_date','date')}</div>
      {draft.kind==='BOQ'&&<div><label>Tambah layanan dari katalog Harga<select value="" onChange={e=>{const service=data.catalog[Number(e.target.value)];changeLines([...(draft.lines||[]),{name:service.name,unit:service.unit,price:service.price,qty:1}]);}}><option value="">Pilih layanan</option>{(data.catalog||[]).map((s,i)=><option key={i} value={i}>{s.category} · {s.name}</option>)}</select></label>{!data.catalog&&<small>Katalog harga belum tersedia.</small>}</div>}
      {draft.lines?.length>0&&<div>{draft.lines.map((line,i)=><div key={i} className={styles.priceLine}><div><b>{line.name}</b><small>{rupiah(line.price)} · {line.unit}</small></div>{draft.kind==='BOQ'?<><input aria-label={'Jumlah '+line.name} type="number" min="0.01" step="0.01" required value={line.qty} onChange={e=>changeLines(draft.lines.map((l,j)=>i===j?{...l,qty:e.target.value}:l))}/><button type="button" onClick={()=>changeLines(draft.lines.filter((_,j)=>i!==j))} aria-label="Hapus baris">×</button></>:<b>× {line.qty}</b>}</div>)}</div>}
      {['finance','sales','technology'].includes(draft.module)&&(draft.lines?.length || draft.source_id?<b>Total {rupiah(draft.amount)}</b>:field('Nilai (Rp)','amount','number'))}{draft.kind==='Invoice'&&field('Sudah dibayar (Rp)','paid','number')}
      <label>Catatan<textarea rows="3" maxLength={4000} value={draft.notes} onChange={e=>editField('notes',e.target.value)}/></label>
      {error&&<p role="alert">{error}</p>}<div className={styles.line}>{data.ceo&&draft.id&&<button type="button" onClick={()=>{if(confirm('Hapus catatan ini?'))mutate('DELETE',draft);}}>Hapus</button>}<button className={styles.primary}>Simpan</button></div>
    </fieldset></form>{draft.id&&['Invoice','BOQ'].includes(draft.kind)&&<div className={styles.documentActions}><button onClick={()=>window.print()}>Cetak / PDF</button>{draft.kind==='BOQ'&&data.ceo&&['Disetujui','Dikirim','Menang'].includes(draft.status)&&<button onClick={()=>{const existing=items.find(r=>r.source_id===draft.id);setDraft(existing||{...blank,module:'finance',kind:'Invoice',status:'Draft',source_id:draft.id,lines:draft.lines,title:'Invoice · '+draft.title,amount:draft.amount,project_id:draft.project_id,party:draft.party});}}>Buka / buat invoice</button>}</div>}
    {draft.id&&draft.kind==='BOQ'&&items.some(r=>r.id===draft.id&&r.status==='Disetujui')&&canEdit('sales',draft.project_id)&&<QuotationMail key={draft.id} row={draft} api={api} enabled={data.mailReady}/>}
    {draft.id&&<div className={styles.print}><img src="/studio/skydio-logo.png" alt="Skydio"/><h2>{draft.kind}</h2><h1>{draft.title}</h1><p>{draft.party} · {date(draft.due_date)}</p><Table><TableHeader><TableRow><TableHead>Layanan</TableHead><TableHead>Jumlah</TableHead><TableHead>Harga</TableHead><TableHead>Subtotal</TableHead></TableRow></TableHeader><TableBody>{draft.lines?.map((l,i)=><TableRow key={i}><TableCell>{l.name}</TableCell><TableCell>{l.qty} {l.unit}</TableCell><TableCell>{rupiah(l.price)}</TableCell><TableCell>{rupiah(l.price*l.qty)}</TableCell></TableRow>)}</TableBody></Table><h2>Total {rupiah(draft.amount)}</h2><p>{draft.notes}</p></div>}</Modal>}
    {grant&&<Modal title="Beri akses modul" close={()=>{if(!busy){setGrant(false);setError('');}}}><form onSubmit={e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.target));mutate('POST',{...values,resource:'grant',can_edit:values.can_edit==='on'});}}><fieldset disabled={busy}><label>Anggota dengan akun PM<select name="member_id" required><option value="">Pilih anggota</option>{data.team.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Modul<select name="module">{Object.entries(modules).filter(([key,m])=>m.kinds||key==='hr').map(([k,m])=><option key={k} value={k}>{m.label}</option>)}</select></label><label>Cakupan proyek<select name="project_id"><option value="">Semua proyek</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Akhir akses<input type="date" min={dateToday()} required name="expires_on"/></label><label><span><input type="checkbox" name="can_edit"/> Boleh menambah dan mengubah catatan</span></label>{error&&<p role="alert">{error}</p>}<button className={styles.primary}>Simpan akses</button></fieldset></form></Modal>}
  </main>;
}







