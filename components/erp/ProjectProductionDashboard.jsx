"use client";

import Link from "next/link";
import { useState } from "react";
import { burnUp, formats, stages } from "@/lib/erp/project-production.mjs";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";

const number = new Intl.NumberFormat("id-ID",{maximumFractionDigits:1});
const rupiah = new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
const day = new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const displayDay = value => Number.isFinite(Date.parse(value)) ? day.format(new Date(value)) : "—";
const show = value => number.format(value);

function FormatFilter({ label, value, onChange }) {
  return <NativeSelect aria-label={label} value={value} onChange={event=>onChange(event.target.value)}>
    <option value="">Semua format</option>
    {formats.map(format=><option key={format.id} value={format.id}>{format.name}</option>)}
  </NativeSelect>;
}

export default function ProjectProductionDashboard({ dashboard, project, saveTarget }) {
  const [burnFormat,setBurnFormat]=useState(""),[pipelineFormat,setPipelineFormat]=useState("");
  const [measure,setMeasure]=useState("minutes"),[review,setReview]=useState(false),[editor,setEditor]=useState(null);
  if (!dashboard) return null;
  if (dashboard.unavailable) return <section role="status">Ringkasan produksi belum tersedia. Muat ulang untuk mencoba lagi.</section>;
  const {tracks,attention,openIssues,plans,completed,pipeline,budget}=dashboard;
  const target=tracks.reduce((sum,track)=>sum+track.targetMinutes,0);
  const duration=tracks.reduce((sum,track)=>sum+track.minutes,0);
  const points=burnUp(plans,completed,burnFormat,measure);
  const maxPoint=Math.max(1,...points.flatMap(point=>[point.target,point.actual]));
  const rows=stages.map(stage=>{
    const entries=pipeline.filter(unit=>unit.stage===stage && (!pipelineFormat || unit.format===pipelineFormat));
    return {stage,active:entries.filter(unit=>["Aktif","Berjalan"].includes(unit.status)).length,
      queued:entries.filter(unit=>unit.status==="Antrean").length,
      blocked:entries.filter(unit=>["Terhambat","Reject"].includes(unit.status)).length};
  });
  const maxQueued=Math.max(...rows.map(row=>row.queued));
  const maxLoad=Math.max(1,...rows.map(row=>row.active+row.queued));
  const blocked=rows.filter(row=>row.blocked>0);
  return <div className="grid min-w-0 gap-3">
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-5">
      <section className="sm:col-span-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2>Durasi lolos QC</h2><span className="module-note">{target ? "Target "+show(target)+" menit" : "Target belum diatur"}</span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {tracks.map(track=><div key={track.id} className="min-w-0 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{track.name}</h3><span className="module-note">{track.ratio}</span></div>
            <p className="my-2"><strong className="text-xl">{show(track.minutes)}</strong> / {track.targetMinutes?show(track.targetMinutes):"—"} menit</p>
            {track.targetMinutes>0&&<progress className="project-production-progress" aria-label={track.name+" lolos QC"} max={track.targetMinutes} value={Math.min(track.minutes,track.targetMinutes)}/>}
            <p className="module-note">{show(track.units)}{track.targetUnits ? " dari "+show(track.targetUnits) : ""} unit lolos QC</p>
          </div>)}
        </div>
      </section>
      <section><h2>Progres keseluruhan</h2><strong className="my-2 block text-xl">{target?show(duration/target*100)+"%":"—"}</strong>
        <p className="module-note">{target ? show(duration)+" dari "+show(target)+" menit lolos QC" : "Target belum diatur"}</p></section>
      <section className="project-production-attention"><h2>Butuh tindakan</h2><strong className="my-2 block text-xl">{attention.length}</strong>
        <p className="module-note">{openIssues} temuan QC terbuka</p>
        <Button variant="link" className="mt-1 p-0" aria-expanded={review} aria-controls="project-attention" onClick={()=>setReview(!review)}>
          {review?"Tutup tinjauan":"Tinjau unit"}
        </Button>
      </section>
      {budget&&<section><h2>Sisa anggaran</h2>
        <strong className="my-2 block break-words text-xl">{budget.remaining == null ? "—" : rupiah.format(budget.remaining)}</strong>
        <p className="module-note">{budget.unavailable?"Anggaran belum bisa dimuat.":budget.remaining==null?"Belum ada anggaran terbit.":budget.remaining<0?"Kelebihan anggaran · "+budget.source:budget.source}</p>
        {!budget.unavailable&&<Link className="mt-2 inline-block underline" href={"/finance?project="+encodeURIComponent(project)}>Lihat Finance</Link>}
      </section>}
    </div>
    {review&&<section id="project-attention"><h2>Unit butuh tindakan</h2>
      {attention.length ? <ul className="mt-3 divide-y divide-border">
        {attention.map((unit,index)=><li key={unit.id||index} className="break-words py-2">
          <strong>{unit.title || "Unit produksi"}</strong><p className="module-note">{[unit.status,unit.pic,unit.due&&displayDay(unit.due)].filter(Boolean).join(" · ")}</p>
          {unit.reasons.map((reason,index)=><p key={index}>{reason}</p>)}
        </li>)}
      </ul> : <p className="module-note mt-2">Belum ada unit yang perlu ditinjau.</p>}
    </section>}
    <h2 className="font-semibold">Pipeline &amp; bottleneck</h2>
    <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Burn-up mingguan</h3>
          {saveTarget&&<Button size="sm" variant="outline" onClick={()=>setEditor({format:burnFormat||"series"})}>+ Target minggu</Button>}
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          <FormatFilter label="Format burn-up" value={burnFormat} onChange={setBurnFormat}/>
          <NativeSelect aria-label="Satuan burn-up" value={measure} onChange={event=>setMeasure(event.target.value)}>
            <option value="minutes">Menit</option><option value="units">Unit</option>
          </NativeSelect>
        </div>
        {points.length ? <>
          <div className="project-production-graph" role="group" aria-label="Target dan realisasi kumulatif" tabIndex={0}>
            {points.map(point=><div className="project-production-point" key={point.week}
              title={displayDay(point.week)+" · Target "+show(point.target)+" · Realisasi "+show(point.actual)}>
              <div className="project-production-bars" aria-hidden="true">
                <i style={{height:(point.target/maxPoint*100)+"%"}}/><i style={{height:(point.actual/maxPoint*100)+"%"}}/>
              </div>
              <span>{displayDay(point.week)}</span><span>{show(point.target)} / {show(point.actual)}</span>
            </div>)}
          </div><p className="module-note mt-2">Biru muda: target · Hijau: realisasi</p>
          {!!saveTarget&&plans.filter(plan=>!burnFormat||plan.format===burnFormat).length>0&&<details className="mt-3">
            <summary className="cursor-pointer">Edit target tersimpan</summary>
            <ul className="mt-2">
              {plans.filter(plan=>!burnFormat||plan.format===burnFormat).map(plan=><li key={plan.week+plan.format}>
                <Button size="sm" variant="link" onClick={()=>setEditor({...plan,editing:true})}>{displayDay(plan.week)} · {formats.find(format=>format.id===plan.format)?.name}</Button>
              </li>)}
            </ul>
          </details>}
        </> : <p className="module-note">{saveTarget?"Tambahkan target mingguan atau catat unit lolos QC untuk melihat grafik.":"Grafik akan tampil setelah target mingguan atau unit lolos QC tercatat."}</p>}
      </section>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Distribusi tahap</h3>
          <FormatFilter label="Format distribusi tahap" value={pipelineFormat} onChange={setPipelineFormat}/>
        </div>
        <ul className="mt-3 divide-y divide-border">
          {rows.map(row=><li key={row.stage} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2">
            <span>{row.stage}</span><span className="module-note">{row.active} aktif / {row.queued} antre</span>
            <progress className="project-production-progress col-span-2" max={maxLoad} value={row.active+row.queued}
              aria-label={row.stage+" · beban tahap"}/>
          </li>)}
        </ul>
        <p className="module-note mt-2">{maxQueued||blocked.length ? [
          maxQueued?"Antrean terbanyak: "+rows.filter(row=>row.queued===maxQueued).map(row=>row.stage).join(", ") : "",
          blocked.length?"Terhambat: "+blocked.map(row=>row.stage+" ("+row.blocked+")").join(", "):""
        ].filter(Boolean).join(" · ") : "Belum ada antrean atau hambatan pada cakupan ini."}</p>
      </section>
    </div>
    {editor&&<TargetEditor key={editor.week+editor.format} plan={editor} close={()=>setEditor(null)} save={saveTarget}/>}
  </div>;
}

function TargetEditor({plan,save,close}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(event) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    setBusy(true);setError("");
    try {
      await save({format:fields.get("format"),week:fields.get("week"),minutes:Number(fields.get("minutes")),units:Number(fields.get("units"))});
      close();
    } catch(error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)close();}}>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader><DialogTitle>{plan.editing?"Edit target minggu":"Tambah target minggu"}</DialogTitle>
        <DialogDescription>Masukkan target tambahan untuk satu format pada minggu yang dipilih.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid grid-cols-1 gap-3 min-[450px]:grid-cols-2">
          <label className="grid gap-1">Format<NativeSelect name="format" defaultValue={plan.format} aria-disabled={plan.editing} disabled={plan.editing}>
            {formats.map(format=><option key={format.id} value={format.id}>{format.name}</option>)}
          </NativeSelect>{plan.editing&&<input type="hidden" name="format" value={plan.format}/>}</label>
          <label className="grid gap-1">Tanggal dalam minggu<Input type="date" name="week" defaultValue={plan.week} readOnly={plan.editing} required/></label>
          <label className="grid gap-1">Target menit<Input type="number" name="minutes" min="0" step="any" defaultValue={plan.minutes ?? 0} required/></label>
          <label className="grid gap-1">Target unit<Input type="number" name="units" min="0" defaultValue={plan.units ?? 0} required/></label>
        </fieldset>
        {error&&<p role="alert">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={close}>Batal</Button>
          <Button type="submit" disabled={busy}>{busy?"Menyimpan…":"Simpan target"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
