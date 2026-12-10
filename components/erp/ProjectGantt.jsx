"use client";
import {Table} from '../ui/table';
import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {AlertTriangle,CalendarDays,Flag,Grid2X2,GanttChart,LayoutList,Pencil,RefreshCw,Search} from 'lucide-react';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {NativeSelect} from '../ui/native-select';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '../ui/dialog';
import {GANTT_START,GANTT_END,dayNumber,ganttAxis,ganttDate,ganttActivities,timelinePhases,jakartaToday,scheduleError} from '@/lib/erp/project-gantt.mjs';
import styles from './project-gantt.module.css';
import ProjectBrick from './ProjectBrick';

function ChartPhase({number,name,detail}){
 return <div className={styles.phaseRow}><div className={styles.phaseLabel}><span>{number}</span><h3>{name}</h3></div><div className={styles.phaseTrack}>{detail}</div></div>;
}
const axis=ganttAxis();
async function request(url,options={}){
 const response=await fetch(url,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json',...options.headers}});
 const body=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(body.error||body.message||'Timeline belum dapat dimuat. Coba lagi.');error.status=response.status;throw error;}
 return body;
}
export default function ProjectGantt({project,members=[],refreshProject}){
 const endpoint='/api/erp-project-studio?project='+encodeURIComponent(project);
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[zoom,setZoom]=useState('month'),[view,setView]=useState('gantt'),[draft,setDraft]=useState(null),[formError,setFormError]=useState(''),[conflict,setConflict]=useState(false);
 const [today,setToday]=useState(''),[viewport,setViewport]=useState({width:0,label:300});const scroller=useRef(null);
 useEffect(()=>{setToday(jakartaToday());},[]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setData(null);setDraft(null);
  request(endpoint,{signal:controller.signal}).then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[endpoint]);
 async function reload(){setLoading(true);setError('');try{setData(await request(endpoint));}catch(e){setError(e.message);}finally{setLoading(false);}}
 const rows=useMemo(()=>ganttActivities(data?.rows?.Episode,data?.rows?.Timeline,members,data?.rows?.Scene),[data,members]);
 const episodeCount=rows.filter(row=>row.kind==='Episode').length;
 const unscheduled=rows.filter(row=>row.range.unscheduled).length;
 const issues=rows.filter(row=>row.range.issue||row.range.outside).length;
 const visible=rows.filter(row=>(filter!=='issues'||row.range.issue||row.range.outside)&&(filter!=='unscheduled'||row.range.unscheduled)&&`${row.number} ${row.title} ${row.picName}`.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id')));
 useEffect(()=>{
  const element=scroller.current;if(!element)return;
  const update=()=>setViewport({width:element.clientWidth,label:window.matchMedia('(max-width:767px)').matches?200:300});
  update();const observer=new ResizeObserver(update);observer.observe(element);return ()=>observer.disconnect();
 },[data,view]);
 const dayWidth=zoom==='week'?22:Math.max(8,(viewport.width-viewport.label)/axis.days),calendarWidth=axis.days*dayWidth;
 const todayOffset=dayNumber(today)===null?null:dayNumber(today)-axis.first;
 const todayVisible=todayOffset!==null&&todayOffset>=0&&todayOffset<axis.days;
 function open(row){setDraft({...row});setFormError('');setConflict(false);setNotice('');}
 async function save(event){
  event.preventDefault();const validation=draft.kind==='Timeline'&&!draft.start&&!draft.end?'':scheduleError(draft.start,draft.end);if(validation){setFormError(validation);return;}
  const original=data.rows[draft.kind].find(row=>row.id===draft.id);if(!original){setFormError('Episode sudah tidak tersedia. Muat ulang Timeline.');return;}
  setBusy(true);setFormError('');
  try{
   await request(endpoint,{method:'POST',body:JSON.stringify({kind:draft.kind,operation:'save',revision:data.revision,record:draft.kind==='Timeline'?{...original,Mulai:draft.start,Tenggat:draft.end,PIC:draft.pic,Status:draft.status}:{...original,Mulai:draft.start,'Target finished':draft.end,PIC:draft.pic}})});
   setData(await request(endpoint));setDraft(null);setNotice('Jadwal disimpan ke database proyek.');refreshProject?.().catch(()=>{});
  }catch(e){setFormError(e.status===409?'Data proyek telah berubah. Tutup dialog, muat ulang, lalu buka kembali episode ini.':e.message);if(e.status===409)setConflict(true);}finally{setBusy(false);}
 }
 const badge=row=>row.range.unscheduled?'Belum dijadwalkan':row.range.issue?'Periksa jadwal':row.range.outside?'Di luar periode':row.kind==='Timeline'?row.status:'Terjadwal';
 return <section className={styles.panel} aria-labelledby="gantt-title">
  <header className={styles.header}><div><div className={styles.eyebrow}><CalendarDays size={15} aria-hidden="true"/>JADWAL PRODUKSI</div><h2 id="gantt-title">Timeline proyek</h2><p>1 Desember 2026 <span aria-hidden="true">—</span> 15 Maret 2027 <span className={styles.period}>105 hari</span></p></div>
   <div className={styles.headerActions}><Button type="button" variant="outline" onClick={reload} disabled={loading||busy} className="min-h-11"><RefreshCw size={15} aria-hidden="true"/>Muat ulang</Button><div className={styles.switcher} role="group" aria-label="Tampilan Timeline"><button type="button" aria-pressed={view==='brick'} onClick={()=>setView('brick')}><Grid2X2 size={16} aria-hidden="true"/>Brick</button><button type="button" aria-pressed={view==='gantt'} onClick={()=>setView('gantt')}><GanttChart size={16} aria-hidden="true"/>Gantt</button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><LayoutList size={16} aria-hidden="true"/>Daftar</button></div></div>
  </header>
  {view==='brick'?<ProjectBrick project={project} refreshToken={data}/>:<>
  <div className={styles.summary} aria-label="Ringkasan jadwal"><div><strong>{loading&&!data?'—':episodeCount}</strong><span>Episode</span></div><div><strong>{loading&&!data?'—':rows.length-issues-unscheduled}</strong><span>Jadwal lengkap</span></div><div><strong>{loading&&!data?'—':unscheduled}</strong><span>Belum dijadwalkan</span></div><div data-warning={issues>0}><strong>{loading&&!data?'—':issues}</strong><span>Perlu diperiksa</span></div><div className={styles.deadline}><Flag size={17} aria-hidden="true"/><span>Target akhir<strong>15 Maret 2027</strong></span></div></div>
  {error&&<div className={styles.message} role="alert">{error}</div>}{notice&&<div className={styles.message} role="status">{notice}</div>}
  {issues>0&&<div className={styles.warning}><AlertTriangle size={16} aria-hidden="true"/><p>{issues} aktivitas memiliki tanggal belum lengkap, urutan tanggal tidak valid, atau berada di luar periode.</p><button type="button" onClick={()=>setFilter(filter==='issues'?'all':'issues')}>{filter==='issues'?'Tampilkan semua':'Periksa jadwal'}</button></div>}
  <div className={styles.toolbar}><label className={styles.search}><Search size={16} aria-hidden="true"/><span className="sr-only">Cari aktivitas, episode, atau PIC</span><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari aktivitas, episode, atau PIC…"/></label><NativeSelect aria-label="Filter jadwal" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Semua jadwal</option><option value="issues">Perlu diperiksa</option><option value="unscheduled">Belum dijadwalkan</option></NativeSelect>
   <div className={styles.scale}>{view==='gantt'&&<><div className={styles.switcher} role="group" aria-label="Skala kalender"><button type="button" aria-pressed={zoom==='week'} onClick={()=>setZoom('week')}>Minggu</button><button type="button" aria-pressed={zoom==='month'} onClick={()=>setZoom('month')}>Bulan</button></div><Button type="button" variant="outline" disabled={!todayVisible||loading} className="min-h-11" onClick={()=>scroller.current?.scrollTo({left:Math.max(0,todayOffset*dayWidth-120),behavior:'auto'})}>Hari ini</Button></>}</div>
  </div>
  {loading&&!data?<p className={styles.empty} role="status">Memuat jadwal proyek…</p>:!rows.length?<p className={styles.empty}>Belum ada aktivitas Timeline atau Episode.</p>:!visible.length?<p className={styles.empty}>Tidak ada aktivitas yang cocok dengan pencarian atau filter.</p>:view==='list'?<div className={styles.listWrap}><Table className={styles.list}><caption className="sr-only">Daftar aktivitas Timeline proyek</caption><thead><tr><th>Aktivitas / Episode</th><th>PIC</th><th>Mulai</th><th>Selesai</th><th>Durasi</th><th>Status</th><th><span className="sr-only">Aksi</span></th></tr></thead>{timelinePhases.map((phase,index)=><tbody key={phase}><tr className={styles.listPhase}><th colSpan={7} scope="rowgroup">{String(index+1).padStart(2,'0')} · {phase} <span>{visible.filter(row=>row.phase===phase).length} aktivitas</span></th></tr>{visible.filter(row=>row.phase===phase).map(row=><tr key={row.id}><td><strong>{row.code}</strong><span className={styles.activityTitle}>{row.title}</span></td><td>{row.picName}</td><td>{ganttDate(row.start)}</td><td>{ganttDate(row.end)}</td><td>{row.range.duration?row.range.duration+' hari':'—'}</td><td>{badge(row)}</td><td><Button type="button" size="sm" variant="outline" onClick={()=>open(row)}>{data.canEdit?'Ubah jadwal':'Lihat detail'}</Button></td></tr>)}</tbody>)}</Table></div>:
  <div className={styles.chartScroll} ref={scroller} tabIndex={0} role="region" aria-label="Gantt produksi; geser ke kanan dan kiri untuk melihat kalender" style={{'--calendar-width':calendarWidth+'px','--day-width':dayWidth+'px'}}>
   <div className={styles.chart}>
    <div className={styles.chartHead}><div className={styles.labelHead}>FASE / AKTIVITAS / PIC<span>{visible.length} aktivitas ditampilkan</span></div><div className={styles.axis}><div className={styles.months}>{axis.months.map(month=><span key={month.label} style={{width:month.days*dayWidth}}>{month.label}</span>)}</div><div className={styles.weeks}>{axis.weeks.map(week=><span key={week.offset} style={{width:week.days*dayWidth}}>{week.label}</span>)}</div></div></div>
    <div className={styles.targetRow}><div className={styles.targetLabel}><Flag size={14} aria-hidden="true"/>Periode proyek</div><div className={styles.targetTrack}><span className={styles.periodLine}/><span className={styles.targetDiamond} aria-label="Target akhir 15 Maret 2027"/><span className={styles.targetText}>15 Mar · Target akhir</span>{todayVisible&&<span className={styles.today} style={{left:todayOffset*dayWidth+dayWidth/2}}><span>Hari ini</span></span>}</div></div>
    {timelinePhases.map((phase,index)=><Fragment key={phase}><ChartPhase number={String(index+1).padStart(2,'0')} name={phase} detail={`${visible.filter(row=>row.phase===phase).length} aktivitas`}/>
    {visible.filter(row=>row.phase===phase).map(row=><div className={styles.chartRow} key={row.id}><button type="button" className={styles.rowLabel} onClick={()=>open(row)} aria-label={(data.canEdit?'Ubah jadwal ':'Detail ')+`${row.code} ${row.title}`}><span className={styles.episode}>{row.code}</span><span className={styles.rowInfo}><strong>{row.title}</strong><span>{row.picName} <span aria-hidden="true">·</span> {row.kind==='Episode'?row.scenes+' scene':badge(row)}</span></span>{row.range.issue&&<AlertTriangle size={16} className={styles.issueIcon} aria-label="Periksa jadwal"/>}</button>
     <div className={styles.track}>{todayVisible&&<span className={styles.today} style={{left:todayOffset*dayWidth+dayWidth/2}}/>}{row.range.unscheduled?<button type="button" className={styles.unscheduled} onClick={()=>open(row)}><CalendarDays size={14} aria-hidden="true"/>{data.canEdit?'Atur tanggal & PIC':'Belum dijadwalkan'}</button>:row.range.issue||row.range.outside?<button type="button" className={styles.issue} onClick={()=>open(row)}><AlertTriangle size={14} aria-hidden="true"/>{row.range.issue||'Jadwal di luar periode'}{row.range.issue&&row.start&&row.end&&<span>{ganttDate(row.start)} — {ganttDate(row.end)}</span>}</button>:<button type="button" className={styles.bar} style={{left:row.range.offset*dayWidth,width:row.range.span*dayWidth}} onClick={()=>open(row)} aria-label={`${row.code}, ${ganttDate(row.start)} sampai ${ganttDate(row.end)}, ${row.range.duration} hari, ${row.picName}`} title={`${ganttDate(row.start)} – ${ganttDate(row.end)} · ${row.range.duration} hari`}><span aria-hidden="true"/><span className={styles.barText}>{ganttDate(row.start).replace(/ 20\d\d$/,'')} — {ganttDate(row.end).replace(/ 20\d\d$/,'')} · {row.range.duration} hari</span></button>}</div>
    </div>)}</Fragment>)}
   </div>
  </div>}
  <footer className={styles.footer}><span><i className={styles.legendBar}/>Jadwal aktivitas</span><span><i className={styles.legendFlag}/>Target akhir</span><p>{data?.canEdit?'Klik aktivitas atau bar untuk mengubah jadwal.':'Klik aktivitas atau bar untuk melihat detail.'} Data tersimpan di proyek; jadwal Episode tetap terhubung.</p></footer>
  </>}
  {draft&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setDraft(null);}}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{data.canEdit?'Ubah jadwal':'Detail jadwal'} · {draft.code}</DialogTitle><DialogDescription>{draft.title}</DialogDescription></DialogHeader><form onSubmit={save} className={styles.scheduleForm}>
   <div className={styles.dateFields}><label>Mulai<Input type="date" value={draft.start} min={GANTT_START} max={GANTT_END} required={draft.kind==='Episode'||Boolean(draft.end)} disabled={!data.canEdit||busy} onChange={e=>setDraft({...draft,start:e.target.value})}/></label><label>Selesai<Input type="date" value={draft.end} min={GANTT_START} max={GANTT_END} required={draft.kind==='Episode'||Boolean(draft.start)} disabled={!data.canEdit||busy} onChange={e=>setDraft({...draft,end:e.target.value})}/></label></div>
   <label>PIC<NativeSelect value={draft.pic} disabled={!data.canEdit||busy} onChange={e=>setDraft({...draft,pic:e.target.value})}><option value="">Pilih PIC</option>{draft.pic&&!members.some(m=>m.id===draft.pic)&&<option value={draft.pic}>{draft.picName}</option>}{members.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</NativeSelect></label>{draft.kind==='Timeline'&&<label>Status<NativeSelect value={draft.status} disabled={!data.canEdit||busy} onChange={e=>setDraft({...draft,status:e.target.value})}>{['Terjadwal','Berjalan','Selesai','Terhambat'].map(status=><option key={status} value={status}>{status}</option>)}</NativeSelect></label>}<p className={styles.formHelp}>Periode: 1 Desember 2026–15 Maret 2027. {draft.kind==='Episode'?'Perubahan disimpan ke Episode yang sama.':'Aktivitas dapat disimpan tanpa tanggal; jadwalkan saat sudah ditentukan.'}</p>{formError&&<p role="alert" className={styles.formError}>{formError}</p>}
   <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setDraft(null)}>{data.canEdit?'Batal':'Tutup'}</Button>{data.canEdit&&<Button type="submit" disabled={busy||conflict}><Pencil size={15} aria-hidden="true"/>{busy?'Menyimpan…':'Simpan jadwal'}</Button>}</DialogFooter>
  </form></DialogContent></Dialog>}
 </section>;
}
