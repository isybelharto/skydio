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
    setLoading(true);setError('');setResult(null);
    fetch('/api/erp-project-studio?dashboard=1&project='+encodeURIComponent(project),{cache:'no-store',signal:controller.signal})
      .then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error||'Statistik belum tersedia.');return body;})
      .then(body=>{if(!controller.signal.aborted)setResult(body);})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[project,attempt]);
  const stats=result?.stats;
  const href=tab=>'/project?'+new URLSearchParams({project,tab});
  const metrics=stats?[
    ['Aset',stats.assets,'asset'],['Episode',stats.episodes,'episode'],['ACT',stats.acts,'storyline'],['Plot',stats.plots,'storyline'],
    ['Scene',stats.scenes,'scene'],['Shot',stats.shots,'storyline'],['Prompt shot',stats.prompts,'storyline'],['Clip shot',stats.clips,'storyline']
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
        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">{metrics.map(([label,value,tab])=><div key={label} className="min-w-0 rounded-md border border-border p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums"><Link href={href(tab)} className="hover:underline" aria-label={'Buka '+label+' '+number.format(value)}>{number.format(value)}</Link></dd>
        </div>)}</dl>
        <p className="module-note mt-3">{stats.scenesWithShots} dari {stats.scenes} Scene memiliki shot · {stats.generated} Video Generated · {stats.finals} video final</p>
        <p className="module-note">Diperbarui {new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(result.updatedAt))} WIB</p>
      </>}
    </section>
    {stats&&<>
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <section><h2 className="font-semibold">Katalog aset</h2><p className="module-note mt-1">{stats.figurants} entri figuran termasuk dalam Character Sheet.</p>
          <Table><TableHeader><TableRow>{['Kategori','Jumlah','Ada media','Disetujui'].map(label=><TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{stats.categories.map(row=><TableRow key={row.category}><TableCell><details><summary className="cursor-pointer font-medium">{row.category}</summary>
              <ul className="mt-2 grid gap-1 text-xs text-muted-foreground">{row.types.map(item=><li key={item.type}>{item.type}: {item.count}</li>)}</ul></details></TableCell>
              <TableCell>{number.format(row.total)}</TableCell><TableCell>{number.format(row.withMedia)}</TableCell><TableCell>{number.format(row.approved)}</TableCell></TableRow>)}</TableBody></Table>
          {!stats.assets&&<p className="module-note mt-3">Belum ada aset pada proyek ini.</p>}
        </section>
        <section><h2 className="font-semibold">Kesiapan aset dan shot</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">{[['Aset disetujui',stats.approved],['Aset belum disetujui',stats.pending],['Aset dengan media',stats.withMedia],['Aset belum ada media',stats.withoutMedia],['Shot dengan prompt',stats.prompts],['Shot belum ada clip',stats.shots-stats.clips]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{number.format(value)}</dd></div>)}</dl>
          <p className="module-note mt-4">Media dihitung dari berkas utama aset yang tersimpan. Clip dihitung dari berkas yang terhubung pada shot.</p>
        </section>
      </div>
      <section className="min-w-0"><h2 className="font-semibold">Rekap per episode</h2>
        <Table className="min-w-[1050px]"><TableHeader><TableRow>{['Episode','Judul','ACT','Plot','Scene','Shot','Prompt','Clip','Premis / Sinopsis','PIC','Mulai','Target selesai'].map(label=><TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{stats.perEpisode.map(row=><TableRow key={row.id}><TableCell>{row.number}</TableCell><TableCell className="min-w-48 font-medium"><Link href={href('storyline')}>{row.title||'Episode tanpa judul'}</Link></TableCell>
            {[row.acts,row.plots,row.scenes,row.shots,row.prompts,row.clips].map((value,index)=><TableCell key={index} className="tabular-nums">{number.format(value)}</TableCell>)}
            <TableCell>{row.premise?'Ada':'Belum'} / {row.synopsis?'Ada':'Belum'}</TableCell><TableCell className="min-w-32">{members.find(member=>member.id===row.pic)?.name||row.pic||'—'}</TableCell><TableCell className="whitespace-nowrap">{date(row.start)}</TableCell><TableCell className="whitespace-nowrap">{date(row.due)}</TableCell>
          </TableRow>)}</TableBody></Table>
        {!stats.episodes&&<p className="module-note mt-3">Belum ada episode pada proyek ini.</p>}
        <p className="module-note mt-2">ACT dihitung per episode dan nama ACT pada plot. Jumlah shot berasal dari data shot yang sudah disimpan.</p>
      </section>
    </>}
  </div>;
}
