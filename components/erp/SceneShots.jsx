"use client";
import {useEffect,useRef,useState} from "react";
import {Download,Plus,Save} from "lucide-react";
import {separateShotDialogue,dialogueVoiceAssets} from "@/lib/erp/shot-dialogue.mjs";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "../ui/dialog";

const empty={masterPrompt:"",audio:"",shots:[]};
async function request(url,body,signal){
  const response=await fetch(url,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store",signal});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Shot belum dapat disimpan.");
  return data;
}
export default function SceneShots({project,scene,assets,canEdit,upload}){
  const endpoint="/api/erp-project-studio?project="+encodeURIComponent(project)+"&shots=1&scene="+encodeURIComponent(scene.id);
  const [draft,setDraft]=useState(empty),[revision,setRevision]=useState(0),[loaded,setLoaded]=useState(false);
  const [active,setActive]=useState(""),[files,setFiles]=useState({}),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[search,setSearch]=useState(""),[preview,setPreview]=useState(null);
  const [showCatalog,setShowCatalog]=useState(false);
  const [voicePreview,setVoicePreview]=useState(null),[voiceBusy,setVoiceBusy]=useState("");
  const lock=useRef(false);
  const load=async(signal)=>{
    const row=await request(endpoint,undefined,signal);
    if(signal?.aborted)return;
    setDraft(row.payload?{...row.payload,shots:(row.payload.shots||[]).map(separateShotDialogue)}:empty);setRevision(row.revision||0);
    setActive(current=>row.payload?.shots?.some(shot=>shot.id===current)?current:row.payload?.shots?.[0]?.id||"");
    setLoaded(true);setError("");
  };
  useEffect(()=>{const controller=new AbortController();setLoaded(false);setVoicePreview(null);setFiles({});setNotice("");load(controller.signal).catch(cause=>{if(!controller.signal.aborted)setError(cause.message);});return()=>controller.abort();},[endpoint]);
  const shot=draft.shots.find(item=>item.id===active);
  const update=(field,value)=>{setNotice("");setDraft(current=>({...current,shots:current.shots.map(item=>item.id===active?{...item,[field]:value}:item)}));};
  const add=()=>{
    const next=Math.max(0,...draft.shots.map(item=>Number(item.code.slice(2))||0))+1;
    const row={id:crypto.randomUUID(),code:"SH"+String(next).padStart(3,"0"),timecode:"",framing:"",scenario:"",prompt:"",dialogue:"",assets:[],assetCodes:[],clip:null};
    setDraft(current=>({...current,shots:[...current.shots,row]}));setActive(row.id);setNotice("");setShowCatalog(false);setSearch("");
  };
  async function save(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{
      const shots=[];
      for(const item of draft.shots){
        const clip=files[item.id]?await upload(files[item.id],"Video"):item.clip;
        shots.push({...item,clip});
        if(files[item.id])setDraft(current=>({...current,shots:current.shots.map(value=>value.id===item.id?{...value,clip}:value)}));
        if(files[item.id])setFiles(current=>{const next={...current};delete next[item.id];return next;});
      }
      const result=await request(endpoint,{revision,payload:{...draft,shots}});
      setRevision(result.revision);setDraft(result.payload);setNotice("Seluruh shot pada Scene tersimpan.");
    }catch(cause){setError(cause.message);}
    finally{lock.current=false;setBusy(false);}
  }
  async function showClip(){
    try{setPreview(await request(endpoint+"&clip="+encodeURIComponent(shot.clip.key)));}
    catch(cause){setError(cause.message);}
  }
  async function openVoice(asset){
    if(!asset.Media?.key)return;
    setVoiceBusy(asset.id);setError("");
    try{
      const params=new URLSearchParams({project,media:asset.Media.key,type:asset.Media.type||"audio/mpeg",name:asset.Media.name||asset["Nama aset"]});
      const result=await request("/api/erp-project-studio?"+params);
      setVoicePreview({...result,title:asset["Nama aset"],name:asset.Media.name||asset["Nama aset"]});
    }catch(cause){setError(cause.message);}
    finally{setVoiceBusy("");}
  }
  const voices=dialogueVoiceAssets(shot?.dialogue,assets);
  const selectedIds=new Set(shot?.assets||[]);
  const referenceCodes=new Set(shot?.assetCodes||[]);
  const matches=assets.filter(asset=>(showCatalog||selectedIds.has(asset.id)||referenceCodes.has(asset.Kode))&&
    [asset.Kode,asset["Nama aset"]].some(value=>String(value||"").toLowerCase().includes(search.trim().toLowerCase())));
  const inputClass="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
  const promptStyle={fontFamily:"ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",lineHeight:1.75,tabSize:2};
  return <section className="grid gap-4">
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {!loaded?<div className="flex items-center gap-3"><p>Memuat shot…</p>{error&&<Button variant="outline" onClick={()=>load().catch(cause=>setError(cause.message))}>Coba lagi</Button>}</div>:<>
      <div className="flex min-w-0 items-center gap-2">
        <div role="tablist" aria-label="Shot dalam Scene" className="flex min-w-0 flex-1 gap-1 overflow-x-auto border-b border-border pb-2">
          {draft.shots.map(item=><Button key={item.id} id={"shot-tab-"+item.id} type="button" role="tab" aria-selected={active===item.id} aria-controls={"shot-panel-"+item.id} variant={active===item.id?"secondary":"ghost"} size="sm" className="shrink-0" onClick={()=>{setActive(item.id);setSearch("");setShowCatalog(false);}}>{item.code}</Button>)}
        </div>
        {canEdit&&<Button type="button" size="sm" variant="outline" disabled={busy||draft.shots.length>=120} onClick={add}><Plus/>Tambah shot</Button>}
      </div>
      {!shot?<p className="text-sm text-muted-foreground">Belum ada shot pada Scene ini.</p>:<div role="tabpanel" id={"shot-panel-"+shot.id} aria-labelledby={"shot-tab-"+shot.id} className="grid gap-4">
        <fieldset disabled={!canEdit||busy} className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Kode shot<Input value={shot.code} onChange={event=>update("code",event.target.value.toUpperCase())}/></label>
            <label className="grid gap-1 text-sm">Timecode<Input value={shot.timecode} placeholder="00:00–00:05" onChange={event=>update("timecode",event.target.value)}/></label>
            <label className="grid gap-1 text-sm">Ukuran / gerak kamera<Input value={shot.framing} onChange={event=>update("framing",event.target.value)}/></label>
          </div>
          <section className="grid gap-2"><h3 className="text-sm font-semibold">Aset referensi</h3>
            {shot.assetCodes.length>0&&<p className="text-xs text-muted-foreground">Kode acuan naskah · {shot.assetCodes.join(", ")}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{showCatalog?"Pilih aset tambahan dari katalog proyek.":"Aset sesuai kode acuan dan pilihan pada shot ini."}</p>
              {canEdit&&<Button type="button" size="sm" variant="outline" onClick={()=>{setShowCatalog(value=>!value);setSearch("");}}>{showCatalog?"Kembali ke aset shot":"Tambah aset lain"}</Button>}
            </div>
            <Input type="search" aria-label="Cari aset referensi shot" placeholder="Cari kode atau nama aset…" value={search} onChange={event=>setSearch(event.target.value)}/>
            <div className="grid max-h-48 gap-1 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
              {matches.map(asset=><label key={asset.id} className="flex items-start gap-2 rounded p-2 text-sm"><input type="checkbox" className="mt-1" style={{width:16,height:16,flex:"0 0 16px"}} checked={shot.assets.includes(asset.id)} onChange={event=>update("assets",event.target.checked?[...shot.assets,asset.id]:shot.assets.filter(id=>id!==asset.id))}/><span>{asset.Kode?asset.Kode+" · ":""}{asset["Nama aset"]}</span></label>)}
              {!matches.length&&<p className="p-2 text-sm text-muted-foreground">{search?"Tidak ada aset yang cocok.":"Belum ada aset referensi untuk shot ini."}</p>}
            </div>
            <p className="text-xs text-muted-foreground">{shot.assets.length} aset dipilih · {(shot.assets.map(id=>assets.find(asset=>asset.id===id)?.["Nama aset"]).filter(Boolean)).join(", ")}</p>
          </section>
          <section className="grid gap-3"><h3 className="text-sm font-semibold">Prompt</h3>
            <div className="grid gap-3 lg:grid-cols-2">
              <label className="grid content-start gap-1 text-sm">Prompt Master
                <textarea className={inputClass+" min-h-52 font-mono"} style={promptStyle} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={draft.masterPrompt} onChange={event=>{setNotice("");setDraft(current=>({...current,masterPrompt:event.target.value}));}}/>
                <span className="text-xs text-muted-foreground">Berlaku untuk semua shot dalam Scene ini.</span>
              </label>
              <label className="grid content-start gap-1 text-sm">Prompt Shot
                <textarea className={inputClass+" min-h-52 font-mono"} style={promptStyle} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={shot.prompt} onChange={event=>update("prompt",event.target.value)}/>
                <span className="text-xs text-muted-foreground">Arahan visual khusus {shot.code}.</span>
              </label>
            </div>
          </section>
          <label className="grid gap-1 text-sm">Dialog / Voice Over<textarea className={inputClass} value={shot.dialogue} placeholder="Dialog dan kode karakter, jika ada…" onChange={event=>update("dialogue",event.target.value)}/></label>
          <label className="grid gap-1 text-sm">Unggah clip<Input key={shot.id} type="file" accept="video/*,.mp4,.webm,.mov,.m4v,.ogv" onChange={event=>setFiles(current=>({...current,[shot.id]:event.target.files?.[0]||null}))}/></label>
          {files[shot.id]&&<p className="text-sm">File baru · {files[shot.id].name}</p>}
        </fieldset>
        {shot.dialogue?.trim()&&<section className="grid gap-3 rounded-md border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Voice Over dari aset karakter</h3>
            <Button asChild size="sm" variant="outline"><a href={"/project?"+new URLSearchParams({project,tab:"asset","asset-group":"audio"})}>Buka aset Audio</a></Button>
          </div>
          {!voices.length&&<p className="text-sm text-muted-foreground">Cantumkan kode karakter dalam dialog, misalnya [GT-CHAR-002], untuk menemukan Voice Over.</p>}
          {voices.map(speaker=><div key={speaker.code} className="grid gap-2 border-t border-border pt-2">
            <p className="text-sm font-medium">{speaker.name} <span className="font-normal text-muted-foreground">· {speaker.code}</span></p>
            {!speaker.voices.length&&<p className="text-xs text-muted-foreground">{speaker.characterId?"Belum ada aset Voice Over yang terhubung ke karakter ini.":"Kode karakter belum tersedia di katalog aset proyek."}</p>}
            {speaker.voices.map(voice=><div key={voice.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 p-2 text-sm">
              <div className="min-w-0"><p className="break-words">{voice["Nama aset"]}</p><p className="text-xs text-muted-foreground">{!voice.Media?.key?"Berkas audio belum diunggah.":voice["Asset lock"]==="Approved"?"Disetujui · siap diunduh":"Menunggu persetujuan untuk unduh."}</p></div>
              <Button type="button" size="sm" variant="outline" disabled={!voice.Media?.key||voiceBusy===voice.id} onClick={()=>openVoice(voice)}>
                {voiceBusy===voice.id?"Memuat…":"Putar Voice Over"}
              </Button>
            </div>)}
          </div>)}
        </section>}
        {shot.clip&&<Button type="button" variant="outline" className="w-fit" onClick={showClip}>Tampilkan clip · {shot.clip.name}</Button>}
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p role="status" className="text-xs text-muted-foreground">{notice||"Perubahan shot tersimpan setelah menekan Simpan shot."}</p>
        {canEdit&&<Button disabled={busy} onClick={save}><Save/>{busy?"Menyimpan…":"Simpan shot"}</Button>}
      </div>
    </>}
    {preview&&<Dialog open onOpenChange={open=>{if(!open)setPreview(null);}}><DialogContent className="sm:max-w-3xl"><DialogHeader><DialogTitle>Clip shot</DialogTitle></DialogHeader><video controls controlsList="nodownload" src={preview.url} className="max-h-[65vh] w-full"/>{preview.downloadUrl&&<Button asChild variant="outline"><a href={preview.downloadUrl}>Unduh clip</a></Button>}</DialogContent></Dialog>}
    {voicePreview&&<Dialog open onOpenChange={open=>{if(!open)setVoicePreview(null);}}><DialogContent><DialogHeader><DialogTitle>{voicePreview.title}</DialogTitle></DialogHeader>
      {voicePreview.url?<audio controls controlsList="nodownload" preload="metadata" src={voicePreview.url} className="w-full"/>:<p className="text-sm text-muted-foreground">Pratinjau audio belum tersedia.</p>}
      {voicePreview.canDownload&&voicePreview.downloadUrl?<Button asChild variant="outline"><a href={voicePreview.downloadUrl} download={voicePreview.name}><Download aria-hidden="true"/>Unduh Voice Over</a></Button>:<p className="text-sm text-muted-foreground">Unduh aktif setelah aset disetujui.</p>}
    </DialogContent></Dialog>}
  </section>;
}
