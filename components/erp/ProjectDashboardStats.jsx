"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {RefreshCw} from 'lucide-react';
import {Button} from '../ui/button';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '../ui/table';

const number=new Intl.NumberFormat('id-ID');
const date=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value)):'—';
export default function ProjectDashboardStats({project,members=[],refreshProject}){
  const [result,setResult]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    fetch('/api/erp-project-studio?dashboard=1&project='+encodeURIComponent(project),{cache:'no-store',signal:controller.signal})
      .then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error||'Statistik belum tersedia.');return body;})
      .then(body=>{if(!controller.signal.aborted)setResult(body);})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[project,attempt]);
  useEffect(()=>{setResult(null);},[project]);
  useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')setAttempt(value=>value+1);};const timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[project]);
  const stats=result?.stats;
  const href=(tab,extra={})=>'/project?'+new URLSearchParams({project,tab,...extra});
  const audioHref=extra=>href('asset',{'asset-group':'audio',...extra});
  const metrics=stats?[
    ['Aset',stats.assets,'asset'],['Episode',stats.episodes,'episode'],['ACT',stats.acts,'storyline'],['Plot',stats.plots,'storyline'],
    ['Scene',stats.scenes,'scene'],['Shot',stats.shots,'storyline'],['Prompt shot',stats.prompts,'storyline'],['Clip shot',stats.clips,'storyline'],['Aset terkait episode',stats.linkedAssets,'asset'],['Relasi aset episode',stats.assetLinks,'episode'],['Dialog',stats.dialogues,'audio'],['MP3 dialog',stats.audio,'audio']
  ]:[];
  return <div className="grid min-w-0 gap-3" aria-busy={loading}>
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Dashboard produksi</h2><p className="module-note">Jumlah dari data yang tersimpan pada proyek ini.</p></div>
        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={()=>{setAttempt(value=>value+1);refreshProject?.().catch(()=>{});}}><RefreshCw aria-hidden="true"/> Muat ulang</Button>
      </div>
      {loading&&<p role="status" className="module-note mt-3">Memuat statistik proyek…</p>}
      {error&&<p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {stats&&<>
        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{metrics.map(([label,value,tab])=><div key={label} className="min-w-0 rounded-md border border-border p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums"><Link href={tab==='audio'?audioHref():href(tab)} className="hover:underline" aria-label={'Buka '+label+' '+number.format(value)}>{number.format(value)}</Link></dd>
        </div>)}</dl>
        <p className="module-note mt-3">{stats.scenesWithShots} dari {stats.scenes} Scene memiliki shot · {stats.generated} Video Generated · {stats.finals} video final</p>
        <p className="module-note">Diperbarui {new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(result.updatedAt))} WIB</p>
      </>}
    </section>
    {stats&&<>
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <section><h2 className="font-semibold">Katalog aset dan dialog</h2><p className="module-note mt-1">{stats.figurants} entri figuran termasuk dalam Character Sheet.</p>
          <Table><TableHeader><TableRow>{['Kategori','Jumlah','Ada media','Disetujui'].map(label=><TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{stats.categories.map(row=><TableRow key={row.category}><TableCell><details><summary className="cursor-pointer font-medium">{row.category}</summary>
              <ul className="mt-2 grid gap-2 text-xs text-muted-foreground">{row.types.map(item=><li key={item.type}><span className="font-medium">{row.category==='Aset Audio'&&item.type==='Voice Over & Dialogue'?'Katalog suara':item.type}</span><span className="block">{number.format(item.count)} entri · {number.format(item.withMedia)} ada media · {number.format(item.approved)} disetujui</span></li>)}</ul></details></TableCell>
              <TableCell>{number.format(row.total)}</TableCell><TableCell>{number.format(row.withMedia)}</TableCell><TableCell>{number.format(row.approved)}</TableCell></TableRow>)}<TableRow><TableCell><details open><summary className="cursor-pointer font-medium">Dialog / Voice Over per Scene</summary><ul className="mt-2 grid gap-2 text-xs text-muted-foreground">{stats.perEpisode.filter(episode=>episode.dialogues>0).map(episode=><li key={episode.id}><Link className="text-primary hover:underline" href={audioHref({episode:episode.id})}>EP{String(episode.number).padStart(2,'0')} · {episode.title}</Link><span className="block">{number.format(episode.dialogues)} dialog · {number.format(episode.audio)} MP3 · {number.format(episode.audioApproved)} disetujui</span></li>)}</ul></details></TableCell><TableCell>{number.format(stats.dialogues)}</TableCell><TableCell>{number.format(stats.audio)}</TableCell><TableCell>{number.format(stats.audioApproved)}</TableCell></TableRow></TableBody></Table>
          <p className="module-note mt-3">{number.format(stats.assets)} aset katalog · {number.format(stats.dialogues)} dialog per Scene. MP3 dihitung dari take aktif.</p>
          {!stats.assets&&<p className="module-note mt-3">Belum ada aset pada proyek ini.</p>}
        </section>
        <section><h2 className="font-semibold">Kesiapan aset dan shot</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">{[['Aset disetujui',stats.approved],['Aset belum disetujui',stats.pending],['Aset dengan media',stats.withMedia],['Aset belum ada media',stats.withoutMedia],['Shot dengan prompt',stats.prompts],['Shot belum ada clip',stats.shots-stats.clips]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{number.format(value)}</dd></div>)}</dl>
          <p className="module-note mt-4">Media dihitung dari berkas utama aset yang tersimpan. Clip dihitung dari berkas yang terhubung pada shot.</p>
        </section>
      </div>
      <section><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Dialog dan Voice Over</h2><Link href={audioHref()} className="text-sm text-primary hover:underline">Buka dialog &amp; MP3</Link></div>
        <dl className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">{[['Dialog',stats.dialogues],['MP3 diunggah',stats.audio],['MP3 disetujui',stats.audioApproved],['MP3 belum diunggah',stats.dialogues-stats.audio],['MP3 ditolak',stats.audioRejected],['Peran belum cocok',stats.unmatchedSpeakers],['Scene dengan dialog',stats.scenesWithDialogue]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{number.format(value)}</dd></div>)}</dl>
      </section>
      <section className="min-w-0"><h2 className="font-semibold">Rekap per episode</h2>
        <Table className="min-w-[1050px]"><TableHeader><TableRow>{['Episode','Judul','ACT','Plot','Scene','Shot','Prompt','Clip','Aset','Dialog','MP3','Premis / Sinopsis','PIC','Mulai','Target selesai'].map(label=><TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{stats.perEpisode.map(row=><TableRow key={row.id}><TableCell>{row.number}</TableCell><TableCell className="min-w-48 font-medium"><Link href={href('storyline',{episode:row.id})}>{row.title||'Episode tanpa judul'}</Link></TableCell>
            {[row.acts,row.plots,row.scenes,row.shots,row.prompts,row.clips].map((value,index)=><TableCell key={index} className="tabular-nums">{number.format(value)}</TableCell>)}
            <TableCell><Link className="text-primary hover:underline" href={href('storyline',{episode:row.id})}>{number.format(row.assets)}</Link></TableCell><TableCell><Link className="text-primary hover:underline" href={audioHref({episode:row.id})}>{number.format(row.dialogues)}</Link></TableCell><TableCell>{number.format(row.audio)}</TableCell>
            <TableCell>{row.premise?'Ada':'Belum'} / {row.synopsis?'Ada':'Belum'}</TableCell><TableCell className="min-w-32">{members.find(member=>member.id===row.pic)?.name||row.pic||'—'}</TableCell><TableCell className="whitespace-nowrap">{date(row.start)}</TableCell><TableCell className="whitespace-nowrap">{date(row.due)}</TableCell>
          </TableRow>)}</TableBody></Table>
        {!stats.episodes&&<p className="module-note mt-3">Belum ada episode pada proyek ini.</p>}
        <p className="module-note mt-2">ACT dihitung per episode dan nama ACT pada plot. Jumlah shot berasal dari data shot yang sudah disimpan.</p>
      </section>
    </>}
  </div>;
}
