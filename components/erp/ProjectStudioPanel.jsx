"use client";
import ErpPagination from "../ui/erp-pagination";

import { useEffect, useRef, useState } from "react";
import { CircleX, Clock3, LockKeyhole, Check, ChevronDown, ChevronRight, FileSpreadsheet, FileVideo, Image as ImageIcon, Info, MessageSquare, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import {assetCodeOptions,filterAssetCodes} from "@/lib/erp/asset-code-filter.mjs";
import { assetPage } from "@/lib/erp/asset-pagination.mjs";
import { assetGroups } from "@/lib/erp/studio-asset-types.mjs";
import { storyStatuses, studioFields, studioFormats } from "@/lib/erp/studio-workspace.mjs";
import { assetTypes, schema } from "@/lib/pm-production";
import { uploadToCloudeka } from "@/lib/erp/cloudeka-upload.mjs";
import ProjectRecordEditor from "../ProjectRecordEditor";
import SceneShots from "./SceneShots";
import ProjectDialoguePanel from "./ProjectDialoguePanel";
import AssetMediaGallery from "./AssetMediaGallery";
import {saveAssetWithRevision} from "@/lib/erp/asset-save.mjs";
import {assetLockPresentation} from "@/lib/erp/asset-lock-presentation.mjs";
import {assetCommentHistory} from "@/lib/erp/asset-comment-history.mjs";
import {formatScriptLines} from "@/lib/erp/script-lines.mjs";
import {episodeFiguran} from "@/lib/erp/figuran-placement.mjs";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../ui/alert-dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

const titles={Asset:"aset",Storyline:"plot","Video Generated":"video","1 Minuted Final":"video final",Episode:"episode",Scene:"scene"};
const required={Asset:["Kategori","Subkategori","Media"],Storyline:["Episode","PIC"],"Video Generated":["Video"],
  "1 Minuted Final":["Ekspor"],Episode:["Judul","Format"],Scene:["Episode","Plot"]};
const fileAccept={Sampul:"image/*",Video:"video/*,.mp4,.webm,.mov,.m4v,.ogv",Ekspor:"video/*,.mp4,.webm,.mov,.m4v,.ogv"};
const fieldLabels={"Nama aset":"Nama","Profile Character":"Profile Character","Prompt Character":"Prompt Character",
  Subkategori:"Jenis aset",Media:"Upload Character Sheet",Sampul:"Upload Profile Picture",
  Video:"Unggah video",Ekspor:"Unggah video final",Transkrip:"Transkrip atau deskripsi media","Asset lock":"Status Asset Lock",
  "Asset Visual":"Aset Visual tambahan (opsional)",Asset:"Aset tambahan (opsional)"};
const primaryFile={Asset:"Media",Storyline:"Video","Video Generated":"Video","1 Minuted Final":"Ekspor"};
const assetGroupLabels={visual:"Visual",scene:"Adegan",audio:"Audio",post:"Pasca-produksi"};
const actLabel=(episode,act,plots=[])=>{
  const record=plots.find(row=>row.Episode===episode?.id&&row.Act===act);
  const firstLine=String(record?.Plot||"").split("\n")[0];
  const title=firstLine.startsWith(act+" — ")?firstLine.slice((act+" — ").length):"Plot";
  return `${act} · ${title}`;
};
const episodeAssetSections=[
  {field:"Asset Character Sheet",label:"Asset Character Sheet",avatar:true},
  {field:"Asset Wardrobe",label:"Asset Wardrobe"},
  {field:"Asset Environment",label:"Asset Environment"},
  {field:"Asset Prop & Vehicle",label:"Asset Prop & Vehicle"},
  {field:"Moodboard",label:"Moodboard"},
  {field:"Storyboard",label:"Storyboard"},
  {field:"OpenPose",label:"OpenPose"},
  {field:"Voice Over",label:"Voice Over"},
  {field:"Sound effect",label:"Sound effect"},
  {field:"Original Score",label:"Original Score"}
];
function episodeDate(value) {
  if(!value)return "—";
  const parsed=new Date(String(value).slice(0,10)+"T00:00:00");
  return Number.isNaN(parsed.getTime())?value:parsed.toLocaleDateString("id-ID");
}
const episodeAssetReferences={
  "Asset Character Sheet":["Aset Visual Utama","Character Sheet"],
  "Asset Wardrobe":["Aset Visual Utama","Wardrobe / Costume Sheet"],
  "Asset Environment":["Aset Visual Utama","Environment / Location Concept"],
  "Asset Prop & Vehicle":["Aset Visual Utama","Prop & Vehicle Sheet"],
  Moodboard:["Aset Visual Utama","Style Reference / Moodboard"],
  Storyboard:["Aset Perencanaan Adegan","Storyboard / Keyframe Images"],
  OpenPose:["Aset Perencanaan Adegan","Depth Maps / Pose Skeletons (OpenPose)"],
  "Voice Over":["Aset Audio","Voice Over & Dialogue"],
  "Sound effect":["Aset Audio","Sound Effects (SFX)"],
  "Original Score":["Aset Audio","Original Score / BGM"]
};
const characterVoiceReference=["Aset Audio","Voice Over & Dialogue"];
const characterTemplateColumns=["Nama Character","Profile Character","Prompt Character","Profile Picture filename (optional)","Character Sheet filename (required)","Voice Over asset names (separate with ;)"];
const voiceOverTemplateColumns=["Nama Character","Voice Over filename (required)"];
const voiceOverCharacterFields=[["Kode","text"],["Nama aset","text"],["Nama Character","@Asset"],["Profile Character","textarea"],["Prompt Character","textarea"],["Media","file"]];
const characterAssetFields=[
  ["Kode","text"],["Nama aset","text"],["Gender",["Male","Female"]],["Profile Character","textarea"],["Prompt Character","textarea"],
  ["Sampul","file"],["Media","file"]
];
const visualAssetModels={"Wardrobe / Costume Sheet":"Wardrobe","Environment / Location Concept":"Environment",
  "Prop & Vehicle Sheet":"Prop & Vehicle","Style Reference / Moodboard":"Moodboard"};
const visualAssetFields=[["Kode","text"],["Nama aset","text"],["Profile Character","textarea"],["Prompt Character","textarea"],
  ["Media","file"]];
const standardAssetCreateFields=visualAssetFields;
const assetTableColumns=["Kode","Nama aset","Gender","Profil","Prompt","Media","Versi"];
const assetUploadLabels={"Wardrobe / Costume Sheet":"Upload Wardrobe","Environment / Location Concept":"Upload Environment",
  "Prop & Vehicle Sheet":"Upload Prop & Vehicle","Style Reference / Moodboard":"Upload Moodboard",
  "Storyboard / Keyframe Images":"Upload Storyboard","Depth Maps / Pose Skeletons (OpenPose)":"Upload OpenPose",
  "Sound Effects (SFX)":"Upload Sound Effect","Original Score / BGM":"Upload Original Score",
  "Upscaled Footage":"Upload Upscaled Footage","Lip-Sync Layers":"Upload Lip-Sync Layer","LUTs & Film Grain":"Upload LUT / Film Grain",
  "Title Cards & Credits":"Upload Title Card"};
const mediaKind=file=>file.type?.match(/^(video|audio|image)\//)?.[1] ||
  (/\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)?"video":/\.(mp3|wav|aac|ogg|m4a)$/i.test(file.name)?"audio":
    /\.(png|jpe?g|gif|webp|avif)$/i.test(file.name)?"image":"");
function nextEpisodeNumber(rows) {
  const highest=rows.reduce((maximum,row)=>{
    const match=String(row.Episode??"").match(/(\d+)\s*$/);
    const value=match?Number(match[1]):NaN;
    return Number.isSafeInteger(value)&&value>0?Math.max(maximum,value):maximum;
  },0);
  return String(highest+1);
}
function nextRecordCode(rows,field,prefix) {
  const highest=rows.reduce((maximum,row)=>{
    const match=String(row[field]||"").match(/(\d+)\s*$/);
    return match?Math.max(maximum,Number(match[1])):maximum;
  },0);
  return prefix+String(highest+1).padStart(3,"0");
}

async function studioRequest(endpoint, options) {
  const response=await fetch(endpoint,{cache:"no-store",...options});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(Error(data.error || "Permintaan Studio gagal."),{status:response.status});
  return data;
}

function StudioAssetThumbnail({file,project,label,onOpen,canDownload,circle=false,compact=false,large=false}) {
  const [media,setMedia]=useState(null);
  useEffect(()=>{
    let active=true;
    setMedia(null);
    if(!file?.key||!file.type?.startsWith("image/"))return ()=>{active=false;};
    const query=new URLSearchParams({media:file.key,type:file.type,name:file.name||file.key});
    studioRequest("/api/erp-project-studio?project="+encodeURIComponent(project)+"&"+query.toString())
      .then(result=>{if(active)setMedia(result);})
      .catch(()=>{if(active)setMedia({error:true});});
    return ()=>{active=false;};
  },[project,file?.key,file?.type,file?.name]);
  if(!file?.key||!file.type?.startsWith("image/"))return null;
  return <button type="button" onClick={()=>onOpen(file,media&&!media.error?media:undefined,canDownload)}
    title={label+": "+(file.name||"")} aria-label={"Tampilkan "+label+" "+(file.name||"")}
    className={`grid shrink-0 justify-items-center gap-1 text-left text-[11px] text-muted-foreground ${compact?"w-16":large?"w-48 lg:w-56":"w-20"}`}>
    <span className={`grid place-items-center overflow-hidden border border-border bg-muted ${compact?"h-16 w-16":large?"h-32 w-48 lg:h-40 lg:w-56":"h-20 w-20"} ${circle?"rounded-full":"rounded-md"}`}>
      {media?.url?<img src={media.url} alt={file.name||label} className={large?"h-full w-full object-contain":"h-full w-full object-cover"}/>:
        <span>{media?.error?"Gambar gagal dimuat":"Memuat…"}</span>}
    </span>
    <span className="truncate">{label}</span>
  </button>;
}

function SelectFilter({label,value,choices,onChange,empty,disabled}) {
  return <label className="grid min-w-0 gap-1 text-sm">{label}
    <NativeSelect className="w-full" value={value} onChange={event=>onChange(event.target.value)} disabled={disabled}>
      {empty&&<option value="">{empty}</option>}
      {choices.map(([id,text])=><option key={id} value={id}>{text}</option>)}
    </NativeSelect>
  </label>;
}

function StorylineWorkspace({data,project,members,canEdit,busy,error,feedback,uploadProgress,openEditor,openPreview,put,reload,refreshProject,upload,mediaButton,setError,setFeedback}) {
  const [structureHidden,setStructureHidden]=useState(false);
  useEffect(()=>{
    try{setStructureHidden(localStorage.getItem("skydio:structure-hidden:"+project)==="true");}catch{}
  },[project]);
  function toggleStructure(){
    setStructureHidden(current=>{
      try{localStorage.setItem("skydio:structure-hidden:"+project,String(!current));}catch{}
      return !current;
    });
  }
  const [selection,setSelection]=useState(null);
  const [search,setSearch]=useState("");
  const [expandedEpisodes,setExpandedEpisodes]=useState(new Set());
  const [expandedActs,setExpandedActs]=useState(new Set());
  const [expandedPlots,setExpandedPlots]=useState(new Set());
  const [sceneTab,setSceneTab]=useState("scenario");
  const [sceneDraft,setSceneDraft]=useState(null);
  const [sceneClip,setSceneClip]=useState(null);
  const [assetSearch,setAssetSearch]=useState("");
  const [assetCategory,setAssetCategory]=useState("");
  const [assetPickerOpen,setAssetPickerOpen]=useState(false);
  const episodes=[...data.rows.Episode].sort((a,b)=>Number(a.Episode)-Number(b.Episode));
  const plots=data.rows.Storyline;
  const scenes=data.rows.Scene;
  const scenesForPlot=plot=>scenes.filter(item=>item.Plot===plot.id||(plot.Scene&&item.id===plot.Scene));
  const selectedRecord=selection?.type==="Episode"?episodes.find(row=>row.id===selection.id):
    selection?.type==="Plot"?plots.find(row=>row.id===selection.id):
    selection?.type==="Scene"?scenes.find(row=>row.id===selection.id):null;
  const selectedEpisodeId=selection?.type==="Episode"?selection.id:
    selection?.type==="Act"?selection.episodeId:selectedRecord?.Episode||
      (selection?.type==="Scene"?plots.find(row=>row.Scene===selection.id)?.Episode:"")||episodes[0]?.id||"";
  const selectedEpisode=episodes.find(row=>row.id===selectedEpisodeId);
  const selectedAct=selection?.type==="Act"?selection.act:selectedRecord?.Act||"";
  const selectedPlot=selection?.type==="Plot"?selectedRecord:
    selection?.type==="Scene"?plots.find(row=>row.id===selectedRecord?.Plot||row.Scene===selectedRecord?.id):
    selection?.type==="Act"?plots.find(row=>row.Episode===selection.episodeId&&row.Act===selection.act):null;
  const selectedScene=selection?.type==="Scene"?selectedRecord:null;
  const episodeExtras=episodeFiguran(selectedEpisode,data.rows.Asset);

  const keyForAct=(episodeId,act)=>episodeId+":"+act;

  useEffect(()=>{
    const valid=selection&&(selection.type==="Episode"?episodes.some(row=>row.id===selection.id):
      selection.type==="Plot"?plots.some(row=>row.id===selection.id):
      selection.type==="Scene"?scenes.some(row=>row.id===selection.id):
      selection.type==="Act"?episodes.some(row=>row.id===selection.episodeId)&&plots.some(row=>row.Episode===selection.episodeId&&row.Act===selection.act):false);
    if(valid||!episodes.length)return;
    const requestedScene=typeof window!=="undefined"?new URLSearchParams(window.location.search).get("scene"):null;
    const requestedEpisode=typeof window!=="undefined"?new URLSearchParams(window.location.search).get("episode"):null;
    const requestedPlot=typeof window!=="undefined"?new URLSearchParams(window.location.search).get("plot"):null;
    const targetPlot=plots.find(row=>row.id===requestedPlot);
    if(targetPlot&&!requestedScene&&!requestedEpisode){setSelection({type:"Plot",id:targetPlot.id});setExpandedEpisodes(new Set([targetPlot.Episode]));setExpandedActs(new Set([keyForAct(targetPlot.Episode,targetPlot.Act)]));setExpandedPlots(new Set([targetPlot.id]));return;}
    const targetEpisode=episodes.find(row=>row.id===requestedEpisode);
    if(targetEpisode&&!requestedScene){setSelection({type:"Episode",id:targetEpisode.id});setExpandedEpisodes(new Set([targetEpisode.id]));return;}
    const firstScene=scenes.find(row=>row.id===requestedScene)||scenes[0];
    const firstEpisode=firstScene?.Episode||episodes[0].id;
    setSelection(firstScene?{type:"Scene",id:firstScene.id}:{type:"Episode",id:firstEpisode});
    setExpandedEpisodes(new Set([firstEpisode]));
    const firstPlot=firstScene&&plots.find(row=>row.id===firstScene.Plot);
    if(firstPlot){setExpandedActs(new Set([keyForAct(firstEpisode,firstPlot.Act)]));setExpandedPlots(new Set([firstPlot.id]));}
  },[data.revision,episodes,plots,scenes,selection]);

  useEffect(()=>{
    setSceneDraft(selectedScene?{...selectedScene}:null);
    setSceneClip(null);
    setAssetPickerOpen(false);
  },[selectedScene?.id,data.revision]);

  function selectNode(node) {
    setSelection(node);
    if(typeof window!=="undefined"){
      const url=new URL(window.location.href);
      url.searchParams.delete("shot");url.searchParams.delete("plot");
      if(node.type==="Scene")url.searchParams.set("scene",node.id);else url.searchParams.delete("scene");
      if(node.type==="Episode")url.searchParams.set("episode",node.id);else url.searchParams.delete("episode");
      window.history.replaceState(window.history.state,"",url);
    }
    setSceneTab("scenario");
    setError("");
  }
  function toggleSet(setter,key) {
    setter(current=>{const next=new Set(current);if(next.has(key))next.delete(key);else next.add(key);return next;});
  }
  function toggleAll() {
    const allOpen=expandedEpisodes.size===episodes.length&&expandedActs.size>=plots.length&&expandedPlots.size>=plots.length;
    if(allOpen){setExpandedEpisodes(new Set());setExpandedActs(new Set());setExpandedPlots(new Set());return;}
    setExpandedEpisodes(new Set(episodes.map(row=>row.id)));
    setExpandedActs(new Set(plots.map(row=>keyForAct(row.Episode,row.Act))));
    setExpandedPlots(new Set(plots.map(row=>row.id)));
  }
  function openPlotEditor(event,episodeId,act) {
    openEditor(event,"Storyline",undefined,{Episode:episodeId,Act:act||"ACT 1"});
  }
  async function saveScene() {
    if(!selectedScene||!sceneDraft)return;
    setError("");
    try {
      const record={...sceneDraft};
      if(sceneClip)record.Video=await upload(sceneClip,"Video");
      await put({operation:"save",kind:"Scene",record});
      await reload();
      refreshProject?.().catch(()=>{});
      setSceneClip(null);
      setFeedback("Scene tersimpan.");
    } catch(saveError) {setError(saveError.message);}
  }
  function sceneAssets() {
    const ids=Array.isArray(sceneDraft?.["Aset referensi"])?sceneDraft["Aset referensi"]:[];
    return ids.map(id=>data.rows.Asset.find(asset=>asset.id===id)).filter(Boolean);
  }
  const chosenIds=new Set(Array.isArray(sceneDraft?.["Aset referensi"])?sceneDraft["Aset referensi"]:[]);
  const normalizedSearch=search.trim().toLocaleLowerCase("id-ID");
  const visibleEpisodes=episodes.filter(ep=>{
    if(!normalizedSearch)return true;
    const episodePlots=plots.filter(row=>row.Episode===ep.id);
    const episodeSceneRows=scenes.filter(row=>row.Episode===ep.id);
    return [ep.Episode,ep.Judul,ep["Premis / logline"],ep.Sinopsis].some(value=>String(value||"").toLocaleLowerCase("id-ID").includes(normalizedSearch))||
      episodePlots.some(row=>[row.Act,row["Kode plot"],row.Plot,row.Prompt].some(value=>String(value||"").toLocaleLowerCase("id-ID").includes(normalizedSearch)))||
      episodeSceneRows.some(row=>[row["Kode scene"],row["Judul scene"],row.Scenario].some(value=>String(value||"").toLocaleLowerCase("id-ID").includes(normalizedSearch)));
  });
  const candidates=data.rows.Asset.filter(asset=>!chosenIds.has(asset.id)&&
    (!assetCategory||asset.Kategori===assetCategory)&&
    [asset.Kode,asset["Nama aset"],asset.Subkategori].some(value=>String(value||"").toLocaleLowerCase("id-ID").includes(assetSearch.trim().toLocaleLowerCase("id-ID"))))
    .slice(0,80);
  const allExpanded=episodes.length>0&&expandedEpisodes.size===episodes.length&&expandedActs.size>=plots.length&&expandedPlots.size>=plots.length;

  return <section className="min-w-0">
    <div className="mb-3 flex justify-start">
      <Button type="button" size="sm" variant="outline" aria-expanded={!structureHidden} aria-controls="episode-structure-panel" onClick={toggleStructure}>
        {structureHidden?<ChevronRight/>:<ChevronDown/>}{structureHidden?"Tampilkan Struktur Episode":"Sembunyikan Struktur Episode"}
      </Button>
    </div>
    <div className={structureHidden?"grid min-w-0 grid-cols-1 gap-3":"grid min-w-0 gap-3 xl:grid-cols-[minmax(280px,.66fr)_minmax(0,1.34fr)]"}>
      <aside id="episode-structure-panel" hidden={structureHidden} className="min-w-0 overflow-hidden rounded-md border border-border bg-card xl:relative xl:min-h-[600px]">
        <div className="flex h-full min-h-0 flex-col xl:absolute xl:inset-0">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div><h2 className="font-semibold">Struktur Episode</h2><p className="module-note">Pilih Act, Plot, atau Scene untuk mengedit.</p></div>
          <Button type="button" size="sm" variant="outline" onClick={toggleAll}>{allExpanded?"Tutup semua":"Buka semua"}</Button>
        </div>
        <div className="shrink-0 border-b border-border p-3">
          <Input type="search" aria-label="Cari Act, Plot, Scene" placeholder="⌕  Cari Act, Plot, Scene…" value={search} onChange={event=>setSearch(event.target.value)}/>
          {canEdit&&<Button type="button" className="mt-2 w-full" size="sm" disabled={!selectedEpisode} onClick={event=>openPlotEditor(event,selectedEpisode?.id,selectedAct)}><Plus/> Tambah plot</Button>}
        </div>
        <div className="max-h-[min(70vh,720px)] min-h-[320px] flex-1 overflow-y-auto p-2 xl:max-h-none xl:min-h-0">
          {!visibleEpisodes.length?<p className="module-empty">Tidak ada hasil yang cocok.</p>:visibleEpisodes.map(ep=>{
            const episodePlots=plots.filter(row=>row.Episode===ep.id||(!row.Episode&&scenes.some(item=>item.id===row.Scene&&item.Episode===ep.id)));
            const episodeScenes=scenes.filter(row=>row.Episode===ep.id);
            const acts=[...new Set(episodePlots.map(row=>row.Act||"ACT 1"))].sort((a,b)=>Number(a.replace(/\D/g,""))-Number(b.replace(/\D/g,"")));
            const episodeOpen=expandedEpisodes.has(ep.id);
            return <div key={ep.id} className="mb-1">
              <div className="flex items-center gap-1">
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={(episodeOpen?"Tutup ":"Buka ")+"Episode "+ep.Episode} aria-expanded={episodeOpen} onClick={()=>toggleSet(setExpandedEpisodes,ep.id)}>
                  {episodeOpen?<ChevronDown/>:<ChevronRight/>}
                </Button>
                <button type="button" className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${selection?.type==="Episode"&&selection.id===ep.id?"bg-muted font-semibold":""}`} onClick={()=>selectNode({type:"Episode",id:ep.id})}>
                  <span className="truncate">{String(ep.Episode).padStart(2,"0")} &nbsp; {ep.Judul||"Episode tanpa judul"}</span><span className="shrink-0 text-xs text-muted-foreground">{episodeScenes.length} Scene</span>
                </button>
              </div>
              {episodeOpen&&<div className="ml-5 border-l border-border pl-2">
                <button type="button" className={`my-1 w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${selection?.type==="Episode"&&selection.id===ep.id?"text-primary":""}`} onClick={()=>selectNode({type:"Episode",id:ep.id})}>• &nbsp; Premis &amp; sinopsis</button>
                {acts.map(act=>{
                  const actPlots=episodePlots.filter(row=>(row.Act||"ACT 1")===act);
                  const actKey=keyForAct(ep.id,act);
                  const actOpen=expandedActs.has(actKey);
                  const actSceneCount=actPlots.reduce((sum,row)=>sum+scenesForPlot(row).filter(item=>item.Episode===ep.id||!item.Episode).length,0);
                  return <div key={actKey}>
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={(actOpen?"Tutup ":"Buka ")+act} aria-expanded={actOpen} onClick={()=>toggleSet(setExpandedActs,actKey)}>{actOpen?<ChevronDown/>:<ChevronRight/>}</Button>
                      <button type="button" className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${selection?.type==="Act"&&selection.episodeId===ep.id&&selection.act===act?"bg-muted font-semibold":""}`} onClick={()=>selectNode({type:"Act",episodeId:ep.id,act})}>
                        <span className="truncate">{actLabel(ep,act,plots)}</span><span className="shrink-0 text-xs text-muted-foreground">{actSceneCount} Scene</span>
                      </button>
                    </div>
                    {actOpen&&<div className="ml-5 border-l border-border pl-2">{actPlots.map(plot=>{
                      const plotScenes=scenesForPlot(plot).filter(item=>item.Episode===ep.id||!item.Episode).sort((a,b)=>Number(a.Urutan)-Number(b.Urutan));
                      const plotOpen=expandedPlots.has(plot.id);
                      return <div key={plot.id}>
                        <div className="flex items-center gap-1">
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={(plotOpen?"Tutup ":"Buka ")+"plot "+plot["Kode plot"]} aria-expanded={plotOpen} onClick={()=>toggleSet(setExpandedPlots,plot.id)}>{plotOpen?<ChevronDown/>:<ChevronRight/>}</Button>
                          <button type="button" className={`min-w-0 flex-1 truncate rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${selection?.type==="Plot"&&selection.id===plot.id?"bg-muted font-semibold":""}`} onClick={()=>selectNode({type:"Plot",id:plot.id})}>Plot · {plot["Kode plot"]||"Tanpa kode"}</button>
                        </div>
                        {plotOpen&&<div className="ml-5 border-l border-border pl-2">{plotScenes.map(item=><button key={item.id} type="button" className={`my-0.5 flex w-full min-w-0 items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-muted ${selection?.type==="Scene"&&selection.id===item.id?"bg-muted font-semibold text-primary":""}`} onClick={()=>selectNode({type:"Scene",id:item.id})}><span>•</span><span className="truncate">{item["Kode scene"]} &nbsp; {item["Judul scene"]||item.Scenario||"Scene"}</span></button>)}
                          {!plotScenes.length&&<p className="px-2 py-1 text-xs text-muted-foreground">Belum ada Scene.</p>}</div>}
                      </div>;
                    })}</div>}
                  </div>;
                })}
              </div>}
            </div>;
          })}
        </div>
        <div className="shrink-0 border-t border-border p-3"><p className="rounded border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Setiap ACT menyimpan Plot; Scene, Scenario, prompt, aset referensi, dan clip dikelola di dalam Plot.</p></div>
        </div>
      </aside>

      <main className="min-w-0 overflow-hidden rounded-md border border-border bg-card">
        {selectedScene&&sceneDraft?<>
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">Scene{sceneDraft.Timecode?" · "+sceneDraft.Timecode:""}</p><h2 className="truncate font-semibold">{sceneDraft["Kode scene"]} · {sceneDraft["Judul scene"]||"Scene"}</h2><p className="mt-1 text-xs text-muted-foreground">Plot · {selectedPlot?.["Kode plot"]||"—"} &nbsp; / &nbsp; {selectedPlot?.Act||"—"}</p></div>
            {canEdit&&selectedPlot&&<div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={event=>openEditor(event,"Scene",selectedScene,selectedPlot)}><Pencil/> Edit Scene</Button><Button type="button" size="sm" variant="outline" onClick={event=>openEditor(event,"Scene",undefined,selectedPlot)}><Plus/> Tambah Scene</Button></div>}
          </header>
          <div className="grid gap-4 p-4">
            {selectedScene.Scenario&&<details open className="rounded-md border border-border p-4">
              <summary className="cursor-pointer text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">Naskah &amp; pengadeganan</summary>
              <div tabIndex={0} role="region" aria-label="Naskah scene" className="mt-3 max-h-[65vh] overflow-y-auto rounded bg-muted/20 p-3 focus-visible:outline focus-visible:outline-2">
                <p className="whitespace-pre-line break-words text-sm leading-6">{formatScriptLines(selectedScene.Scenario)}</p>
              </div>
            </details>}
            <SceneShots key={selectedScene.id} project={project} scene={selectedScene} assets={data.rows.Asset} canEdit={canEdit} upload={upload}/>
          </div>
        </>:selectedPlot?<>
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3"><div><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{selectedPlot.Act} · Episode {selectedEpisode?.Episode}</p><h2 className="font-semibold">{selectedPlot["Kode plot"]||"Plot"}</h2><p className="mt-1 text-xs text-muted-foreground">{selectedEpisode?.Judul} · PIC {members.find(item=>item.id===selectedPlot.PIC)?.name||selectedPlot.PIC||"—"}</p></div><div className="flex gap-2">{canEdit&&<><Button type="button" size="sm" variant="outline" onClick={event=>openEditor(event,"Storyline",selectedPlot)}><Pencil/> Edit plot</Button><Button type="button" size="sm" onClick={event=>openEditor(event,"Scene",undefined,selectedPlot)}><Plus/> Tambah Scene</Button></>}</div></header>
            <div className="grid gap-4 p-4"><section><p className="mb-1 text-sm font-semibold">Plot</p><p className="whitespace-pre-wrap text-sm leading-6">{selectedPlot.Plot||"Belum ada uraian plot."}</p></section>{selectedPlot.Prompt&&<section><p className="mb-1 text-sm font-semibold">Prompt</p><p className="whitespace-pre-wrap text-sm">{selectedPlot.Prompt}</p></section>}
            {episodeExtras.length>0&&<section className="rounded-md border border-border p-3"><h3 className="text-sm font-semibold">Figuran Episode {selectedEpisode?.Episode} ({episodeExtras.length})</h3><p className="mt-1 text-xs text-muted-foreground">Daftar figuran episode untuk penyiapan plot. Penempatan per shot mengikuti aset referensi shot.</p><ul className="mt-3 grid gap-2 sm:grid-cols-2">{episodeExtras.map(asset=><li key={asset.id} className="rounded bg-muted/40 px-3 py-2 text-sm"><strong className="font-medium">{asset.Kode}</strong> · {asset["Nama aset"]}</li>)}</ul></section>}
            <div className="border-t border-border pt-3"><h3 className="mb-2 font-semibold">Scene ({scenesForPlot(selectedPlot).length})</h3>{scenesForPlot(selectedPlot).sort((a,b)=>Number(a.Urutan)-Number(b.Urutan)).map(item=><button key={item.id} type="button" className="mb-1 flex w-full items-start justify-between gap-3 rounded bg-muted/40 px-3 py-2 text-left text-sm hover:bg-muted" onClick={()=>selectNode({type:"Scene",id:item.id})}><span><strong>{item["Kode scene"]}</strong> · {item["Judul scene"]||item.Scenario}</span><span className="shrink-0 text-xs text-muted-foreground">{item.Timecode}</span></button>)}</div>
          </div>
        </>:selection?.type==="Act"?<>
          <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3"><div><p className="text-[11px] uppercase tracking-wide text-muted-foreground">Episode {selectedEpisode?.Episode}</p><h2 className="font-semibold">{actLabel(selectedEpisode,selectedAct,plots)}</h2><p className="mt-1 text-sm text-muted-foreground">{selectedEpisode?.Judul}</p></div>{canEdit&&<Button type="button" size="sm" onClick={event=>openPlotEditor(event,selectedEpisode?.id,selectedAct)}><Plus/> Tambah plot</Button>}</header>
          <div className="grid gap-3 p-4">{plots.filter(row=>row.Episode===selectedEpisode?.id&&row.Act===selectedAct).map(row=><button key={row.id} type="button" className="grid gap-2 rounded-md border border-border p-3 text-left hover:bg-muted/40" onClick={()=>selectNode({type:"Plot",id:row.id})}><strong>{row["Kode plot"]}</strong><span className="line-clamp-3 text-sm text-muted-foreground">{row.Plot}</span></button>)}</div>
        </>:selectedEpisode?<>
          <header className="grid gap-3 border-b border-border px-4 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(300px,1fr)_auto] lg:items-center">
            <div className="min-w-0"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">Episode {selectedEpisode.Episode}</p><h2 className="truncate font-semibold">{selectedEpisode.Judul||"Episode tanpa judul"}</h2></div>
            <dl className="grid min-w-0 grid-cols-3 gap-2 text-xs">
              <div className="min-w-0"><dt className="text-muted-foreground">Mulai</dt><dd className="truncate font-medium">{episodeDate(selectedEpisode.Mulai||selectedEpisode.start)}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Selesai</dt><dd className="truncate font-medium">{episodeDate(selectedEpisode["Target finished"]||selectedEpisode.due)}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">PIC</dt><dd className="truncate font-medium">{members.find(item=>item.id===(selectedEpisode.PIC||selectedEpisode.pic))?.name||selectedEpisode.PIC||selectedEpisode.pic||"—"}</dd></div>
            </dl>
            {canEdit&&<div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={event=>openEditor(event,"Episode",selectedEpisode)}><Pencil/> Edit Episode</Button><Button type="button" size="sm" onClick={event=>openPlotEditor(event,selectedEpisode.id)}><Plus/> Tambah plot</Button></div>}
          </header>
          <div className="grid gap-4 p-4">
            <section className="rounded-md border border-border p-4"><h3 className="mb-1 font-semibold">Premis / logline</h3><p className="whitespace-pre-wrap text-sm leading-6">{selectedEpisode["Premis / logline"]||"Belum ada premis."}</p></section>
            <section className="rounded-md border border-border p-4"><h3 className="mb-1 font-semibold">Sinopsis</h3><p className="whitespace-pre-wrap text-sm leading-6">{selectedEpisode.Sinopsis||"Belum ada sinopsis."}</p></section>
            <section className="rounded-md border border-border p-4">
              <h3 className="mb-2 font-semibold">Aset Episode</h3>
              <div className="divide-y divide-border">
                {episodeAssetSections.map(section=>{
                  const refs=Array.isArray(selectedEpisode[section.field])?selectedEpisode[section.field]:selectedEpisode[section.field]?[selectedEpisode[section.field]]:[];
                  const selected=refs.map(id=>data.rows.Asset.find(asset=>asset.id===id)).filter(Boolean);
                  const missing=refs.length-selected.length;
                  return <div key={section.field} className="py-3 first:pt-1 last:pb-1">
                    <h4 className="text-sm font-medium">{section.label}</h4>
                    {selected.length>0&&<div className="mt-2 flex gap-3 overflow-x-auto pb-1">
                      {selected.map(asset=>{
                        const file=section.avatar&&asset.Sampul?.key?asset.Sampul:asset.Media?.key?asset.Media:asset.Sampul;
                        const label=asset["Nama aset"]||asset.Kode||section.label;
                        return file?.type?.startsWith("image/")?
                          <StudioAssetThumbnail key={asset.id} file={file} project={project} label={label} onOpen={openPreview} canDownload={asset["Asset lock"]==="Approved"} circle={section.avatar} compact/>:
                          file?.key?<div key={asset.id} className="grid w-24 shrink-0 justify-items-center gap-1 text-center">{mediaButton(file,label,{canDownload:asset["Asset lock"]==="Approved"})}<span className="max-w-full truncate text-[11px] text-muted-foreground">{label}</span></div>:
                          <div key={asset.id} className="grid w-16 shrink-0 justify-items-center gap-1 text-center"><span className={`grid h-16 w-16 place-items-center border border-border bg-muted text-xs font-medium ${section.avatar?"rounded-full":"rounded-md"}`}>{label.slice(0,2).toLocaleUpperCase("id-ID")}</span><span className="max-w-full truncate text-[11px] text-muted-foreground">{label}</span></div>;
                      })}
                    </div>}
                    {missing>0&&<p className="mt-2 text-xs text-amber-700">{missing} aset tersimpan tetapi tidak ditemukan di katalog proyek.</p>}
                    {!refs.length&&<p className="mt-1 text-xs text-muted-foreground">Belum ada aset dipilih.</p>}
                  </div>;
                })}
              </div>
            </section>
          </div>
        </>:<div className="module-empty">Pilih Episode, ACT, Plot, atau Scene dari pohon di sebelah kiri.</div>}
      </main>
    </div>
    {feedback&&<p role="status" className="mt-2 text-sm">{feedback}</p>}
  </section>;
}

export default function ProjectStudioPanel({project,kind,assetGroup,refreshProject,members=[]}) {
  const endpoint="/api/erp-project-studio?project="+encodeURIComponent(project);
  const [data,setData]=useState(null),[error,setError]=useState(""),[feedback,setFeedback]=useState("");
  const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(null),[preview,setPreview]=useState(null),[textPreview,setTextPreview]=useState(null),[commentDraft,setCommentDraft]=useState(null),[uploadProgress,setUploadProgress]=useState("");
  const [bulkOpen,setBulkOpen]=useState(false),[bulkFile,setBulkFile]=useState(null),[bulkMediaFiles,setBulkMediaFiles]=useState([]);
  const [bulkBusy,setBulkBusy]=useState(false),[bulkError,setBulkError]=useState(""),[bulkProgress,setBulkProgress]=useState("");
  const [voiceBulkOpen,setVoiceBulkOpen]=useState(false),[voiceBulkFile,setVoiceBulkFile]=useState(null),[voiceBulkMediaFiles,setVoiceBulkMediaFiles]=useState([]);
  const [voiceBulkBusy,setVoiceBulkBusy]=useState(false),[voiceBulkError,setVoiceBulkError]=useState(""),[voiceBulkProgress,setVoiceBulkProgress]=useState("");
  const [groupId,setGroupId]=useState(assetGroups.some(group=>group.id===assetGroup)?assetGroup:assetGroups[0].id);
  const [typeIndex,setTypeIndex]=useState(0),[query,setQuery]=useState("");
  const [catalogTarget,setCatalogTarget]=useState("");
  useEffect(()=>{if(kind!=="Asset"||!data)return;const id=new URLSearchParams(window.location.search).get("asset");const asset=data.rows.Asset.find(row=>row.id===id);if(!asset)return;const targetGroup=assetGroups.find(group=>group.title===asset.Kategori);const index=assetTypes[asset.Kategori]?.indexOf(asset.Subkategori);if(targetGroup&&index>=0){setGroupId(targetGroup.id);setTypeIndex(index);setCatalogTarget(asset.id);setQuery(asset.Kode||asset["Nama aset"]);}},[project,kind,!!data]);
  const [codeFilter,setCodeFilter]=useState("");
  useEffect(()=>{setCodeFilter("");},[project,kind,groupId,typeIndex]);
  const [assetPaging,setAssetPaging]=useState({scope:"",page:1});
  useEffect(()=>{setAssetPaging({scope:"",page:1});},[project,kind,groupId,typeIndex,query,codeFilter]);
  const [episode,setEpisode]=useState(""),[scene,setScene]=useState(""),[plot,setPlot]=useState(""),[actFilter,setActFilter]=useState(""),[status,setStatus]=useState("");
  const trigger=useRef(null);
  const reload=async()=>setData(await studioRequest(endpoint));
  useEffect(()=>{
    const controller=new AbortController();
    studioRequest(endpoint,{signal:controller.signal}).then(setData).catch(error=>{
      if(!controller.signal.aborted)setError(error.message);
    });
    return ()=>controller.abort();
  },[endpoint]);
  const group=assetGroups.find(item=>item.id===groupId);
  const subcategory=assetTypes[group.title][typeIndex];
  const characterAssetType=kind==="Asset"&&group.id==="visual"&&group.types[typeIndex]?.[0]==="character";
  const voiceOverAssetType=kind==="Asset"&&group.id==="audio"&&group.types[typeIndex]?.[0]==="dialogue";
  const isStory=kind==="Storyline";
  const addingAsset=draft?.kind==="Asset"&&!draft.existing;
  const characterEditor=draft?.kind==="Asset"&&draft.values.Kategori==="Aset Visual Utama"&&draft.values.Subkategori==="Character Sheet";
  const standaloneVoiceRole=draft?.kind==="Asset"&&/^(?:VO|CAST)-/.test(draft.values.Kode||"");
  const voiceOverEditor=draft?.kind==="Asset"&&draft.values.Kategori==="Aset Audio"&&draft.values.Subkategori==="Voice Over & Dialogue";
  const structuredVisualEditor=draft?.kind==="Asset"&&Object.hasOwn(visualAssetModels,draft.values.Subkategori);

  function label(collection, id) {
    const item=data?.rows[collection]?.find(row=>row.id===id);
    return item?.[schema[collection]?.fields[0][0]] || id || "—";
  }
  function options(name,type) {
    const choices=Array.isArray(type) ? type : type==="subasset" ? assetTypes[draft.values.Kategori] || [] : null;
    if(type==="subasset") {
      const types=assetGroups.find(group=>group.title===draft.values.Kategori)?.types || [];
      return choices.map((value,index)=>[value,types[index]?.[1] || value]);
    }
    if(choices) return choices.map(value=>[value,value]);
    if(type?.startsWith?.("@")) {
      const multi=type.endsWith("[]");
      const collection=type.slice(1,multi?-2:undefined);
      let rows=data.rows[collection]||[];
      if(kind==="Asset"&&name==="Voice Over") {
        rows=rows.filter(row=>row.Kategori===characterVoiceReference[0]&&row.Subkategori===characterVoiceReference[1]);
      }
      if(kind==="Asset"&&name==="Nama Character") {
        rows=rows.filter(row=>(row.Kategori==="Aset Visual Utama"&&row.Subkategori==="Character Sheet")||(row.Kategori==="Aset Audio"&&row.Subkategori==="Voice Over & Dialogue"&&/^(?:VO|CAST)-/.test(row.Kode||"")));
      }
      if(["Episode","Storyline"].includes(draft?.kind)&&collection==="Personel") {
        const choices=members.map(member=>[member.id,member.name||member.id]);
        const selected=draft?.values?.PIC;
        if(selected&&!choices.some(([id])=>id===selected))choices.unshift([selected,selected+" · tersimpan"]);
        return choices;
      }
      if(draft?.kind==="Episode"&&collection==="Asset") {
        const reference=episodeAssetReferences[name];
        if(reference)rows=rows.filter(row=>row.Kategori===reference[0]&&row.Subkategori===reference[1]);
        else if(name==="Asset Visual")rows=rows.filter(row=>row.Kategori==="Aset Visual Utama"&&row.Subkategori!=="Wardrobe / Costume Sheet");
        else if(name==="Asset Wardrobe")rows=rows.filter(row=>row.Kategori==="Aset Visual Utama"&&row.Subkategori==="Wardrobe / Costume Sheet");
        if(name==="Asset") {
          const selected=new Set([draft?.values?.["Asset Visual"],draft?.values?.["Asset Wardrobe"],
            ...Object.keys(episodeAssetReferences).map(field=>draft?.values?.[field])].filter(Boolean));
          rows=rows.filter(row=>!selected.has(row.id)||row.id===draft?.values?.Asset);
        }
        return rows.map(row=>[row.id,[label(collection,row.id),row.Subkategori,row.Versi?"v"+row.Versi:""].filter(Boolean).join(" · ")]);
      }
      if(draft?.kind==="Storyline"&&collection==="Episode") {
        return rows.map(row=>[row.id,[row.Episode,row.Judul].filter(Boolean).join(" · ")]);
      }
      if(draft?.kind==="Scene"&&collection==="Storyline") {
        const chosenEpisode=draft.values.Episode;
        return rows.filter(row=>!chosenEpisode||row.Episode===chosenEpisode||
          (!row.Episode&&data.rows.Scene.some(item=>item.id===row.Scene&&item.Episode===chosenEpisode)))
          .map(row=>[row.id,[row["Kode plot"],row.Act].filter(Boolean).join(" · ")]);
      }
      return rows.map(row=>[row.id,label(collection,row.id)]);
    }
    return null;
  }
  function openEditor(event,editKind,row,parentPlot) {
    trigger.current=event.currentTarget;
    const legacyScene=row?.Scene&&data.rows.Scene.find(item=>item.id===row.Scene);
    const defaults=editKind==="Asset"?{Kategori:group.title,Subkategori:subcategory,"Asset lock":"Menunggu persetujuan",Versi:1,
        ...(subcategory==="Character Sheet"?{"Profile Character":"","Prompt Character":"","Voice Over":[]}: {}),
        ...(subcategory==="Voice Over & Dialogue"?{"Nama Character":""}: {})}:
      editKind==="Storyline"?{Episode:parentPlot?.Episode||episode||legacyScene?.Episode||"",Act:parentPlot?.Act||actFilter||"ACT 1","Kode plot":nextRecordCode(data.rows.Storyline,"Kode plot","PLT-"),"Status video":"Pending",Retry:0}:
      editKind==="Episode"?{Episode:row?.Episode||nextEpisodeNumber(data.rows.Episode),Format:data.project.format || studioFormats[0]}:
      editKind==="Scene"?{Episode:parentPlot?.Episode||episode||"",Plot:parentPlot?.id||"","Kode scene":nextRecordCode(data.rows.Scene,"Kode scene","SC-"),
        Urutan:data.rows.Scene.filter(item=>item.Episode===(parentPlot?.Episode||episode)).length+1,Scenario:"",Prompt:"","Aset referensi":[]}:{"Versi":1,QC:"Menunggu"};
    const description=editKind==="Asset" ? (row?.Kategori||group.title)+" · "+(row?.Subkategori||group.types[typeIndex][1]) : undefined;
    setDraft({kind:editKind,existing:!!row,baseRecord:row?structuredClone(row):null,baseRevision:data.revision,description,values:{...defaults,...row,
      ...(editKind==="Asset"?{"Profile Character":row?.["Profile Character"]||row?.["Asset Profile"]||row?.Transkrip||"","Prompt Character":row?.["Prompt Character"]||row?.["Asset Prompt"]||""}:{}),
      id:row?.id || crypto.randomUUID()}});
    setError("");setFeedback("");
  }
  function update(name,value) {
    setDraft(current=>{
      const values={...current.values,[name]:value,
        ...(name==="Kategori"&&{Subkategori:assetTypes[value]?.[0] || ""})};
      if(name==="Nama Character") {
        const character=data?.rows.Asset.find(row=>row.id===value);
        values["Nama aset"]=character?"Voice Over - "+character["Nama aset"]:"";
      }
      return {...current,values};
    });
  }
  function put(body) {
    return studioRequest(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,revision:data.revision})});
  }
  async function upload(file,field,{audioOnly=false,onProgress}={}) {
    const mime=mediaKind(file);
    if(!file.size||file.size>1_000_000_000||(field==="Sampul"&&mime!=="image")||(["Video","Ekspor"].includes(field)&&mime!=="video")||(audioOnly&&mime!=="audio")) {
      throw Error(file.size>1_000_000_000?"Ukuran file maksimal 1 GB.":audioOnly?"Pilih berkas audio yang valid.":"Pilih berkas "+(field==="Sampul"?"gambar":"media")+" yang valid.");
    }
    const type=file.type||"application/octet-stream";
    const report=message=>{setUploadProgress(message);onProgress?.(message);};
    report("Menyiapkan unggahan "+file.name+"…");
    const ticket=await studioRequest(endpoint+"&upload=prepare",{method:"POST",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({size:file.size,type})});
    let transferError=null;
    report("Mengunggah "+file.name+" · 0%");
    try {
      await uploadToCloudeka(file,{url:ticket.url,headers:ticket.headers},fraction=>
        report("Mengunggah "+file.name+" · "+Math.round(fraction*100)+"%"));
    } catch(error) {transferError=error;}
    report("Memvalidasi "+file.name+"…");
    try {
      const saved=await studioRequest(endpoint+"&upload=complete",{method:"POST",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({key:ticket.key,size:file.size,type})});
      return {...saved,name:file.name,type:file.type||saved.type};
    } catch(error) {
      throw new Error("Verifikasi file di Cloudeka gagal: "+(error?.message||"Coba lagi.")+(transferError?.message?" (Transfer: "+transferError.message+")":""));
    }
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);setError("");setUploadProgress("");
    try {
      const record={...draft.values};
      for(const [name,type] of studioFields(draft.kind)) {
        if(type==="file"&&record[name] instanceof File) {
          record[name]=await upload(record[name],name,{audioOnly:voiceOverEditor&&name==="Media"});
          update(name,record[name]);
        }
      }
      if(voiceOverEditor&&!record["Nama aset"]?.trim()) {
        const character=data.rows.Asset.find(item=>item.id===record["Nama Character"]);
        const filename=String(record.Media?.name||"Voice Over").replace(/\.[^.]+$/,"");
        record["Nama aset"]=(character?.["Nama aset"]||"Voice Over")+" - "+filename;
      }
      if(draft.kind==="Asset"){
        await saveAssetWithRevision({base:draft.baseRecord,record,revision:draft.baseRevision,
          read:()=>studioRequest(endpoint),onRefresh:setData,
          write:(entry,revision)=>studioRequest(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"save",kind:"Asset",record:entry,revision})})});
      }else await put({operation:"save",kind:draft.kind,record});
      await reload();
      refreshProject?.().catch(()=>{});
      setDraft(null);setFeedback("Catatan produksi tersimpan.");
    } catch (error) {setError(error.message);} finally {setBusy(false);setUploadProgress("");}
  }
  async function importBulkCharacters(event) {
    event.preventDefault();
    setBulkBusy(true);setBulkError("");setBulkProgress("Membaca workbook…");
    let saved=0;
    try {
      if(!bulkFile||!bulkFile.name.toLowerCase().endsWith(".xlsx"))throw Error("Pilih file Excel .xlsx.");
      const {default:ExcelJS}=await import("exceljs");
      const workbook=new ExcelJS.Workbook();
      await workbook.xlsx.load(await bulkFile.arrayBuffer());
      const worksheet=workbook.getWorksheet("Characters")||workbook.worksheets[0];
      if(!worksheet)throw Error("Sheet Characters tidak ditemukan.");
      const headers=worksheet.getRow(1).values.slice(1).map(value=>String(value??"").trim());
      const columns=new Map(headers.map((header,index)=>[header,index+1]));
      const missing=characterTemplateColumns.filter(header=>!columns.has(header));
      if(missing.length)throw Error("Kolom template tidak lengkap: "+missing.join(", "));
      const cell=(row,name)=>String(row.getCell(columns.get(name)).text||"").trim();
      const fileKey=name=>name.split(/[\\/]/).pop().trim().toLocaleLowerCase("id-ID");
      const mediaByName=new Map();
      for(const file of bulkMediaFiles) {
        const key=fileKey(file.name);
        mediaByName.set(key,[...(mediaByName.get(key)||[]),file]);
      }
      const voices=data.rows.Asset.filter(asset=>asset.Kategori===characterVoiceReference[0]&&asset.Subkategori===characterVoiceReference[1]);
      const existingNames=new Set(data.rows.Asset.filter(asset=>asset.Kategori==="Aset Visual Utama"&&asset.Subkategori==="Character Sheet")
        .map(asset=>String(asset["Nama aset"]||"").trim().toLocaleLowerCase("id-ID")));
      const names=new Set();
      const rows=[];
      const problems=[];
      for(let number=2;number<=worksheet.rowCount;number++) {
        const row=worksheet.getRow(number);
        const values=characterTemplateColumns.map(header=>cell(row,header));
        if(values.every(value=>!value))continue;
        const [name,profile,prompt,pictureName,sheetName,voiceNames]=values;
        const gender=columns.has("Gender")?cell(row,"Gender"):"";
        if(!["","Male","Female"].includes(gender))problems.push("Baris "+number+": Gender harus Male, Female, atau kosong.");
        if(!name)problems.push("Baris "+number+": Nama Character wajib diisi.");
        const normalized=name.toLocaleLowerCase("id-ID");
        if(name&&names.has(normalized))problems.push("Baris "+number+": Nama Character duplikat di template.");
        if(name&&existingNames.has(normalized))problems.push("Baris "+number+": nama karakter sudah ada di proyek.");
        if(name)names.add(normalized);
        const picture=pictureName?mediaByName.get(fileKey(pictureName))||[]:[];
        const sheet=sheetName?mediaByName.get(fileKey(sheetName))||[]:[];
        if(pictureName&&picture.length!==1)problems.push("Baris "+number+": file Profile Picture tidak ditemukan atau namanya duplikat.");
        if(!sheetName||sheet.length!==1)problems.push("Baris "+number+": file Character Sheet wajib dipilih dan harus cocok dengan nama file.");
        const voiceIds=[];
        for(const voiceName of voiceNames.split(";").map(item=>item.trim()).filter(Boolean)) {
          const matches=voices.filter(asset=>String(asset["Nama aset"]||"").trim().toLocaleLowerCase("id-ID")===voiceName.toLocaleLowerCase("id-ID"));
          if(matches.length!==1)problems.push("Baris "+number+": Voice Over “"+voiceName+"” tidak ditemukan atau namanya duplikat.");
          else if(!voiceIds.includes(matches[0].id))voiceIds.push(matches[0].id);
        }
        rows.push({number,name,gender,profile,prompt,picture:picture[0],sheet:sheet[0],voiceIds});
      }
      if(!rows.length)throw Error("Workbook belum berisi baris karakter.");
      if(rows.length>200)problems.push("Maksimal 200 karakter dalam satu kali impor.");
      if(problems.length)throw Error(problems.slice(0,12).join("\\n"));
      let revision=data.revision;
      for(let index=0;index<rows.length;index++) {
        const item=rows[index];
        setBulkProgress("Mengunggah karakter "+(index+1)+" dari "+rows.length+"…");
        const media=await upload(item.sheet,"Media",{onProgress:setBulkProgress});
        const picture=item.picture?await upload(item.picture,"Sampul",{onProgress:setBulkProgress}):undefined;
        const record={id:crypto.randomUUID(),"Nama aset":item.name,Gender:item.gender,Kategori:"Aset Visual Utama",Subkategori:"Character Sheet",
          Versi:1,"Asset lock":"Menunggu persetujuan","Profile Character":item.profile,"Prompt Character":item.prompt,
          "Voice Over":item.voiceIds,Media:media,...(picture?{Sampul:picture}:{})};
        await studioRequest(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({operation:"save",kind:"Asset",record,revision})});
        revision++;
        saved++;
      }
      await reload();
      refreshProject?.().catch(()=>{});
      setBulkOpen(false);setBulkFile(null);setBulkMediaFiles([]);setBulkProgress("");
      setFeedback(saved+" karakter berhasil ditambahkan.");
    } catch(error) {
      if(saved)await reload().catch(()=>{});
      setBulkError(saved?saved+" karakter tersimpan sebelum impor berhenti. "+error.message:error.message);
      setBulkProgress("");
    } finally {setBulkBusy(false);}
  }
  async function importBulkVoiceOvers(event) {
    event.preventDefault();
    setVoiceBulkBusy(true);setVoiceBulkError("");setVoiceBulkProgress("Membaca workbook…");
    let saved=0;
    try {
      if(!voiceBulkFile||!voiceBulkFile.name.toLowerCase().endsWith(".xlsx"))throw Error("Pilih file Excel .xlsx.");
      const {default:ExcelJS}=await import("exceljs");
      const workbook=new ExcelJS.Workbook();
      await workbook.xlsx.load(await voiceBulkFile.arrayBuffer());
      const worksheet=workbook.getWorksheet("Voice Overs")||workbook.worksheets[0];
      if(!worksheet)throw Error("Sheet Voice Overs tidak ditemukan.");
      const headers=worksheet.getRow(1).values.slice(1).map(value=>String(value??"").trim());
      const columns=new Map(headers.map((header,index)=>[header,index+1]));
      const missing=voiceOverTemplateColumns.filter(header=>!columns.has(header));
      if(missing.length)throw Error("Kolom template tidak lengkap: "+missing.join(", "));
      const cell=(row,name)=>String(row.getCell(columns.get(name)).text||"").trim();
      const fileKey=name=>name.split(/[\/]/).pop().trim().toLocaleLowerCase("id-ID");
      const filesByName=new Map();
      for(const file of voiceBulkMediaFiles) {
        const key=fileKey(file.name);
        filesByName.set(key,[...(filesByName.get(key)||[]),file]);
      }
      const characters=data.rows.Asset.filter(asset=>(asset.Kategori==="Aset Visual Utama"&&asset.Subkategori==="Character Sheet")||(asset.Kategori==="Aset Audio"&&asset.Subkategori==="Voice Over & Dialogue"&&/^(?:VO|CAST)-/.test(asset.Kode||"")));
      const rows=[];
      const problems=[];
      for(let number=2;number<=worksheet.rowCount;number++) {
        const row=worksheet.getRow(number);
        const [characterName,fileName]=voiceOverTemplateColumns.map(header=>cell(row,header));
        if(!characterName&&!fileName)continue;
        const matches=characters.filter(character=>String(character["Nama aset"]||"").trim().toLocaleLowerCase("id-ID")===characterName.toLocaleLowerCase("id-ID"));
        if(matches.length!==1)problems.push("Baris "+number+": Nama Character tidak ditemukan atau tidak unik.");
        const files=fileName?filesByName.get(fileKey(fileName))||[]:[];
        if(files.length!==1)problems.push("Baris "+number+": file Voice Over tidak ditemukan atau namanya duplikat.");
        else if(mediaKind(files[0])!=="audio")problems.push("Baris "+number+": file Voice Over harus berupa audio.");
        rows.push({number,character:matches[0],file:files[0]});
      }
      if(!rows.length)throw Error("Workbook belum berisi baris Voice Over.");
      if(rows.length>200)problems.push("Maksimal 200 Voice Over dalam satu kali impor.");
      if(problems.length)throw Error(problems.slice(0,12).join("\n"));
      let revision=data.revision;
      for(let index=0;index<rows.length;index++) {
        const item=rows[index];
        setVoiceBulkProgress("Mengunggah Voice Over "+(index+1)+" dari "+rows.length+"…");
        const media=await upload(item.file,"Media",{audioOnly:true,onProgress:setVoiceBulkProgress});
        const filename=item.file.name.replace(/\.[^.]+$/,"");
        const record={id:crypto.randomUUID(),"Nama aset":item.character["Nama aset"]+" - "+filename,
          Kategori:"Aset Audio",Subkategori:"Voice Over & Dialogue",Versi:1,"Asset lock":"Menunggu persetujuan",
          "Nama Character":item.character.id,Media:media};
        await studioRequest(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({operation:"save",kind:"Asset",record,revision})});
        revision++;
        saved++;
      }
      await reload();
      refreshProject?.().catch(()=>{});
      setVoiceBulkOpen(false);setVoiceBulkFile(null);setVoiceBulkMediaFiles([]);setVoiceBulkProgress("");
      setFeedback(saved+" Voice Over berhasil ditambahkan.");
    } catch(error) {
      if(saved)await reload().catch(()=>{});
      setVoiceBulkError(saved?saved+" Voice Over tersimpan sebelum impor berhenti. "+error.message:error.message);
      setVoiceBulkProgress("");
    } finally {setVoiceBulkBusy(false);}
  }
  async function mutate(operation,record) {
    setBusy(true);setError("");
    try {
      await put({operation,kind,record});
      await reload();
      refreshProject?.().catch(()=>{});
      setConfirm(null);setDraft(null);
      if(kind==="Asset")setPreview(null);
      if(operation==="delete"&&plot===record.id)setPlot("");
      setFeedback(operation==="delete"?"Catatan dihapus dari proyek.":kind==="Asset"?"":"Video dilepas dari plot.");
    } catch(error) {setError(error.message);} finally {setBusy(false);}
  }
  async function saveAssetComment() {
    if(!commentDraft)return;
    const comment=commentDraft.value.trim();
    if(!comment){setError("Isi komentar terlebih dahulu.");return;}
    const timestamp=new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date());
    const previous=String(commentDraft.record.Catatan||"").trim();
    const history=[previous,"["+timestamp+" WIB] "+comment].filter(Boolean).join("\n\n");
    if(history.length>20000){setError("Riwayat komentar aset sudah mencapai batas 20.000 karakter.");return;}
    setBusy(true);setError("");
    try {
      await put(data.canEdit?{operation:"save",kind:"Asset",record:{...commentDraft.record,Catatan:history}}:
        {operation:"comment",kind:"Asset",record:{id:commentDraft.record.id,comment}});
      await reload();
      refreshProject?.().catch(()=>{});
      setCommentDraft(null);setFeedback("");
    } catch(error) {setError(error.message);} finally {setBusy(false);}
  }
  async function openPreview(file,prepared,canDownload=true) {
    setPreview({file,...(prepared||{}),canDownload:data?.canDownload!==false&&(prepared?.canDownload??canDownload)});
    if(prepared?.url)return;
    try {
      const query=new URLSearchParams({media:file.key,type:file.type||"application/octet-stream",name:file.name||file.key});
      const {url,downloadUrl,canDownload:allowedDownload}=await studioRequest(endpoint+"&"+query.toString());
      setPreview(current=>current?.file===file?{file,url,downloadUrl,canDownload:allowedDownload??canDownload}:current);
    } catch(error) {
      setPreview(current=>current?.file===file?{file,error:error.message}:current);
    }
  }
  if(!data)return <section role={error?"alert":"status"}>{error||"Memuat ruang Studio…"}</section>;
  const scenes=data.rows.Scene.filter(row=>!episode||row.Episode===episode);
  const episodeForPlot=row=>row.Episode||data.rows.Scene.find(item=>item.id===row.Scene)?.Episode||"";
  const plots=data.rows.Storyline.filter(row=>(!episode||episodeForPlot(row)===episode)&&(!actFilter||row.Act===actFilter));
  const matching=(isStory?plots:data.rows[kind]).filter(row=>{
    if(kind==="Asset"&&catalogTarget&&row.id!==catalogTarget)return false;
    if(kind==="Asset"&&(row.Kategori!==group.title||row.Subkategori!==subcategory))return false;
    if(isStory&&((plot&&row.id!==plot)||(status&&(row["Status video"]||"Pending")!==status)))return false;
    const context=isStory?[
      ...scenes.filter(item=>item.Plot===row.id||(row.Scene&&item.id===row.Scene)).flatMap(item=>[item["Kode scene"],item["Judul scene"],item.Scenario]),
      label("Episode",episodeForPlot(row))]:[];
    return [...Object.values(row),...context].some(value=>typeof value==="string"&&value.toLowerCase().includes(query.trim().toLowerCase()));
  });

  const codeOptions=assetCodeOptions(data.rows.Asset.filter(row=>row.Kategori===group.title&&row.Subkategori===subcategory));
  const found=kind==="Asset"?filterAssetCodes(matching,codeFilter,subcategory==="Character Sheet"):matching;
  const assetPageScope=JSON.stringify([project,kind,groupId,typeIndex,query,codeFilter]);
  const assetResult=assetPage(found,assetPaging.scope===assetPageScope?assetPaging.page:1);
  const tableRows=kind==="Asset"?assetResult.rows:found;
  const goToAssetPage=page=>setAssetPaging({scope:assetPageScope,page});

  function mediaButton(file,text="Tampilkan media",{canDownload=true,disabled=false}={}) {
    return file?.key&&<Button type="button" size="sm" variant="outline" disabled={disabled} onClick={()=>openPreview(file,undefined,canDownload)}><FileVideo/>{text}</Button>;
  }
  return <div className="grid min-w-0 gap-3">
    {isStory&&<StorylineWorkspace data={data} project={project} members={members} canEdit={data.canEdit} busy={busy} error={error} feedback={feedback}
      uploadProgress={uploadProgress} openEditor={openEditor} openPreview={openPreview} put={put} reload={reload} refreshProject={refreshProject} upload={upload}
      mediaButton={mediaButton} setError={setError} setFeedback={setFeedback}/>}
    {!isStory&&<section>
      {catalogTarget&&<p className="mb-3 text-sm text-muted-foreground">Aset yang ditautkan dari dialog. <Button type="button" variant="link" size="sm" onClick={()=>{setCatalogTarget("");setQuery("");const url=new URL(window.location.href);url.searchParams.delete("asset");window.history.replaceState(window.history.state,"",url);}}>Tampilkan semua aset</Button></p>}
      {kind==="Asset" ? <>
        <h2 className="sr-only">Daftar aset</h2>
        <div role="group" aria-label="Kategori aset" className="flex flex-wrap gap-1 border-b border-border pb-3">
          {assetGroups.map(item=><Button key={item.id} type="button" size="sm"
            variant={item.id===groupId?"secondary":"ghost"} aria-label={item.title} aria-pressed={item.id===groupId}
            onClick={()=>{setCatalogTarget("");setQuery("");setGroupId(item.id);setTypeIndex(0);}}>
            {assetGroupLabels[item.id]}
          </Button>)}
        </div>
        <div className="my-3 flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-[1_1_16rem] items-end gap-1 sm:max-w-sm">
            <label htmlFor="studio-asset-type" className="grid min-w-0 flex-1 gap-1 text-sm [&_[data-slot=native-select-wrapper]]:w-full">
              Jenis aset
              <NativeSelect id="studio-asset-type" value={group.types[typeIndex][0]}
                onChange={event=>{setCatalogTarget("");setQuery("");setTypeIndex(group.types.findIndex(([id])=>id===event.target.value));}}>
                {group.types.map(([id,title])=><option key={id} value={id}>{title}</option>)}
              </NativeSelect>
            </label>
            <Popover>
              <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="Panduan aset">
                <Info aria-hidden="true"/>
              </Button></PopoverTrigger>
              <PopoverContent align="start" sideOffset={8} aria-label="Panduan aset" className="w-80 max-w-[calc(100vw-2rem)] space-y-3 text-sm">
                <div><PopoverTitle>{group.phase}</PopoverTitle><PopoverDescription>{group.description}</PopoverDescription></div>
                <div><PopoverTitle>{group.types[typeIndex][1]}</PopoverTitle><PopoverDescription>{group.types[typeIndex][2]}</PopoverDescription></div>
              </PopoverContent>
            </Popover>
          </div>
          {!voiceOverAssetType&&<>
          <Input type="search" className="min-w-0 flex-[1_1_11rem] sm:max-w-xs" aria-label="Cari aset"
            placeholder="Cari aset…" value={query} onChange={event=>setQuery(event.target.value)}/>
          <label htmlFor="studio-asset-code" className="grid min-w-40 gap-1 text-sm [&_[data-slot=native-select-wrapper]]:w-full">
            Kode utama
            <NativeSelect id="studio-asset-code" value={codeFilter} onChange={event=>setCodeFilter(event.target.value)}>
              <option value="">Semua kode</option>
              {codeOptions.map(code=><option key={code} value={code}>{code==="__uncoded"?"Tanpa kode":code}</option>)}
            </NativeSelect>
          </label>
          {data.canEdit&&<div className="ml-auto flex flex-wrap gap-2">
            {characterAssetType?<>
              <Button type="button" variant="outline" onClick={event=>openEditor(event,kind)}><Plus/> Tambah Character</Button>
              <Button type="button" onClick={()=>{setBulkOpen(true);setBulkError("");setBulkProgress("");}}><FileSpreadsheet/> Tambah Bulk Character</Button>
            </>:voiceOverAssetType?<>
              <Button type="button" variant="outline" onClick={event=>openEditor(event,kind)}><Plus/> Tambah Voice Over</Button>
              <Button type="button" onClick={()=>{setVoiceBulkOpen(true);setVoiceBulkError("");setVoiceBulkProgress("");}}><FileSpreadsheet/> Tambah Bulk Voice Over</Button>
            </>:<Button type="button" onClick={event=>openEditor(event,kind)}><Plus/> Tambah aset</Button>}
          </div>}
          </>}
        </div>
      </> : <>
      <div className="project-toolbar"><div><h2>{isStory?"Daftar plot":kind}</h2>
        {kind==="Scene"&&<p className="module-note">Buat scene dari plot terkait agar alur Episode tetap tersambung.</p>}</div>
        {data.canEdit&&!isStory&&kind!=="Scene"&&<Button size="sm" onClick={event=>openEditor(event,kind)}>
          <Plus/> Tambah {titles[kind]}</Button>}
      </div>
      <div className="my-3 flex flex-wrap gap-2">
        <Input className="w-full max-w-sm" aria-label={"Cari "+titles[kind]} placeholder={isStory?"Cari episode, scene, plot, atau tag aset…":"Cari "+titles[kind]+"…"} value={query} onChange={event=>setQuery(event.target.value)}/>
        {isStory&&<NativeSelect aria-label="Status video" value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">Semua status video</option>{storyStatuses.map(item=><option key={item}>{item}</option>)}
        </NativeSelect>}
        <span className="module-note self-center">{found.length} {titles[kind]}</span>
      </div>
      </>}
      {voiceOverAssetType&&!catalogTarget?<ProjectDialoguePanel project={project} legacyCount={found.length}/>:<>
      {feedback&&<p role="status" className="mb-2">{feedback}</p>}
      {error&&!draft&&!confirm&&<p role="alert" className="mb-2">{error}</p>}
      {!found.length ? <p className="module-empty">{query||status?"Tidak ada hasil yang cocok.":
        isStory&&!data.rows.Episode.length?"Tambahkan episode untuk mulai menyiapkan plot.":"Belum ada "+titles[kind]+" pada cakupan ini."}</p> :
        isStory ? <div className="grid gap-3">
          {found.map(row=>{
            const plotScenes=data.rows.Scene.filter(item=>item.Plot===row.id||(row.Scene&&item.id===row.Scene));
            const chosenAssets=ids=>(Array.isArray(ids)?ids:ids?[ids]:[]).map(id=>data.rows.Asset.find(asset=>asset.id===id)).filter(Boolean);
            const episodeRecord=data.rows.Episode.find(item=>item.id===episodeForPlot(row));
            return <article key={row.id} className="grid min-w-0 gap-4 rounded-md border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{row["Kode plot"]}</h3>
                  <Badge variant="secondary">{row.Act||"ACT 1"}</Badge><Badge variant="outline">Episode {episodeRecord?.Episode||"—"}</Badge></div>
                  <p className="mt-1 text-sm font-medium">{episodeRecord?.Judul||"Episode tanpa judul"} · PIC {members.find(item=>item.id===row.PIC)?.name||label("Personel",row.PIC)}</p>
                  <p className="mt-3 whitespace-pre-wrap text-sm">{row.Plot||"Belum ada uraian plot."}</p>
                  {row.Prompt&&<details className="mt-2"><summary className="cursor-pointer text-sm font-medium">Prompt plot</summary><p className="mt-1 whitespace-pre-wrap text-sm">{row.Prompt}</p></details>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.canEdit&&<><Button size="sm" variant="outline" onClick={event=>openEditor(event,"Storyline",row)}><Pencil/> Edit plot</Button>
                    <Button size="sm" onClick={event=>openEditor(event,"Scene",undefined,row)}><Plus/> Tambah scene</Button></>}
                  {mediaButton(row.Video,"Tampilkan clip")}
                </div>
              </div>
              <div className="grid gap-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">Scene</h4><span className="module-note">{plotScenes.length} scene</span></div>
                {plotScenes.length?plotScenes.map(item=>{
                  const refs=chosenAssets(item["Aset referensi"]);
                  return <div key={item.id} className="grid gap-3 rounded-md bg-muted/50 p-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong>{item["Kode scene"]}</strong>
                      {item["Judul scene"]&&<span>· {item["Judul scene"]}</span>}{item.Timecode&&<Badge variant="outline">{item.Timecode}</Badge>}</div>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{item.Scenario||"Belum ada scenario."}</p>
                      {item.Prompt&&<details className="mt-2"><summary className="cursor-pointer text-sm font-medium">Prompt</summary><p className="mt-1 whitespace-pre-wrap text-sm">{item.Prompt}</p></details>}
                      {refs.length>0&&<p className="module-note mt-2">Aset: {refs.map(asset=>asset.Kode?asset.Kode+" · "+asset["Nama aset"]:asset["Nama aset"]).join(", ")}</p>}
                    </div>
                    <div className="flex flex-wrap items-start gap-2">{mediaButton(item.Video,"Tampilkan clip")}
                      {data.canEdit&&<Button size="sm" variant="outline" onClick={event=>openEditor(event,"Scene",item,row)}><Pencil/> Edit scene</Button>}</div>
                  </div>;
                }):<p className="module-empty py-4">Belum ada scene pada plot ini.</p>}
              </div>
            </article>;
          })}
        </div> : <Table><TableHeader><TableRow>
          {(kind==="Asset"?(subcategory==="Character Sheet"?assetTableColumns:assetTableColumns.filter(column=>column!=="Gender")):kind==="Episode"?["Episode","Judul","Premis / logline","Sinopsis","PIC","Target finished"]:schema[kind].cols.filter(column=>column!=="Subkategori")).map(column=><TableHead key={column} className={kind==="Asset"&&column==="Media"?"min-w-52 lg:min-w-60":undefined}>{column==="Nama aset"?"Nama":column}</TableHead>)}
          {kind==="Episode"&&<TableHead>Aset untuk diunduh</TableHead>}
          {kind==="Asset"?<><TableHead>Aksi</TableHead><TableHead>Asset lock</TableHead></>:<TableHead>Aksi</TableHead>}
        </TableRow></TableHeader><TableBody>{tableRows.map(row=><TableRow key={row.id}>
          {(kind==="Asset"?(subcategory==="Character Sheet"?assetTableColumns:assetTableColumns.filter(column=>column!=="Gender")):kind==="Episode"?["Episode","Judul","Premis / logline","Sinopsis","PIC","Target finished"]:schema[kind].cols.filter(column=>column!=="Subkategori")).map(column=>{
            const type=schema[kind].fields.find(([field])=>field===column)?.[1];
            const collection=type?.startsWith?.("@")?type.slice(1).replace(/\[\]$/ ,""):null;
            const value=type==="@Personel"?(members.find(member=>member.id===row[column])?.name||row[column]):
              type?.endsWith?.("[]")?(Array.isArray(row[column])?row[column]:row[column]?[row[column]]:[]).map(id=>label(collection,id)).join(", "):
              type?.startsWith?.("@")?label(collection,row[column]):row[column];
            const assetText=column==="Profil"?(row["Profile Character"]||row["Asset Profile"]||row.Transkrip):column==="Prompt"?(row["Prompt Character"]||row["Asset Prompt"]):null;
            if(kind==="Asset"&&["Profil","Prompt"].includes(column))return <TableCell key={column}>
              {assetText?<div className="max-h-40 min-w-48 max-w-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">{assetText}</div>:"—"}
            </TableCell>;
            return <TableCell key={column}>{kind==="Asset"&&column==="Media"?null:kind==="Episode"&&["Premis / logline","Sinopsis"].includes(column)
                ? value?<Button type="button" variant="link" className="h-auto max-w-64 justify-start whitespace-normal px-0 py-1 text-left"
                    onClick={()=>setTextPreview({title:column,episode:row.Judul||("Episode "+row.Episode),content:value})}>
                    {value.length>72?value.slice(0,72)+"…":value}</Button>:"—":value||"—"}
              {kind!=="Asset"&&column===schema[kind].cols[0]&&(row.Catatan||row.Transkrip||row["Profile Character"]||row["Prompt Character"]||row["Voice Over"]||row["Nama Character"])&&
                <details className="mt-1 max-w-xs whitespace-normal break-words">
                  <summary className="cursor-pointer text-muted-foreground">{row["Nama Character"]?"Voice Over dan karakter":"Profil, prompt, dan Voice Over"}</summary>
                  {row["Nama Character"]&&<p className="mt-1"><strong>Nama Character:</strong> {label("Asset",row["Nama Character"])}</p>}
                  {row["Profile Character"]&&<p className="mt-1 whitespace-pre-wrap"><strong>Profil:</strong> {row["Profile Character"]}</p>}
                  {row["Prompt Character"]&&<p className="mt-1 whitespace-pre-wrap"><strong>Prompt:</strong> {row["Prompt Character"]}</p>}
                  {row.Catatan&&<p className="mt-1 whitespace-pre-wrap">{row.Catatan}</p>}
                  {row.Transkrip&&<p className="mt-1 whitespace-pre-wrap">{row.Transkrip}</p>}
                  {(Array.isArray(row["Voice Over"])?row["Voice Over"]:row["Voice Over"]?[row["Voice Over"]]:[]).map(id=>{
                    const voice=data.rows.Asset.find(item=>item.id===id);
                    return <div key={id} className="mt-1 flex flex-wrap items-center gap-2"><span>{voice?.["Nama aset"]||id}</span>{voice?.Media?.key&&mediaButton(voice.Media,voice["Asset lock"]==="Approved"?"Unduh voice over":"Menunggu persetujuan",{canDownload:voice["Asset lock"]==="Approved",disabled:voice["Asset lock"]!=="Approved"})}</div>;
                  })}
                </details>}
              {kind==="Asset"&&column==="Nama aset"&&row["Nama Character"]&&<p className="mt-1 text-xs text-muted-foreground">Character · {label("Asset",row["Nama Character"])}</p>}
              {kind==="Asset"&&column==="Media"&&<div className="flex flex-wrap items-start gap-2">
                {row.Sampul?.type?.startsWith("image/")&&<StudioAssetThumbnail file={row.Sampul} project={project} label={row.Subkategori==="Character Sheet"?"Profile Picture":"Sampul"} canDownload={row["Asset lock"]==="Approved"} onOpen={openPreview}/>}
                {row.Media?.type?.startsWith("image/")&&<StudioAssetThumbnail file={row.Media} project={project} label={row.Subkategori||"Media aset"} canDownload={row["Asset lock"]==="Approved"} large onOpen={openPreview}/>}
                
{row.Media?.key&&!row.Media.type?.startsWith("image/")&&mediaButton(row.Media,row["Asset lock"]==="Approved"&&data.canDownload!==false?"Tampilkan / unduh":"Tampilkan",{canDownload:row["Asset lock"]==="Approved"})}
                
{row.Sampul?.key&&!row.Sampul.type?.startsWith("image/")&&mediaButton(row.Sampul,row["Asset lock"]==="Approved"?"Tampilkan sampul":"Tampilkan",{canDownload:row["Asset lock"]==="Approved"})}
                {!row.Media?.key&&!row.Sampul?.key&&<span className="text-muted-foreground">Belum ada media</span>}
              </div>}
            </TableCell>;
          })}
          {kind==="Episode"&&<TableCell>{(()=>{
            const selected=Object.keys(episodeAssetReferences).flatMap(field=>{
              const ids=Array.isArray(row[field])?row[field]:row[field]?[row[field]]:[];
              return ids.map(id=>({field,asset:data.rows.Asset.find(item=>item.id===id)})).filter(item=>item.asset);
            });
            return selected.length?<details className="min-w-48">
              <summary className="cursor-pointer text-sm">{selected.length} aset · akses unduh</summary>
              <div className="grid gap-2 pt-2">{selected.map(({field,asset})=><div key={field+asset.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words text-xs">{field}: {asset["Nama aset"]}</span>
                
{asset.Media?.key?mediaButton(asset.Media,asset["Asset lock"]==="Approved"?"Unduh":"Menunggu persetujuan",{canDownload:asset["Asset lock"]==="Approved",disabled:asset["Asset lock"]!=="Approved"}):<span className="text-xs text-muted-foreground">Berkas tidak tersedia</span>}
              </div>)}</div>
            </details>:<span className="text-muted-foreground">—</span>;
          })()}</TableCell>}
          {kind==="Asset"?<TableCell><div className="flex items-center gap-1">
            {(data.canEdit||data.canApprove)&&<>
              <Button type="button" size="icon" variant="ghost" aria-label="Tolak aset" title="Tolak aset"
                disabled={row["Asset lock"]==="Ditolak"||busy} className="text-destructive hover:text-destructive" onClick={()=>mutate("review",{id:row.id,"Asset lock":"Ditolak"})}><X/></Button>
              <Button type="button" size="icon" variant="ghost" aria-label="Setujui aset" title="Setujui aset"
                disabled={row["Asset lock"]==="Approved"||busy} onClick={()=>mutate("review",{id:row.id,"Asset lock":"Approved"})}><Check/></Button>
            </>}
            {(data.canEdit||data.canApprove)&&row.Media?.key&&row.Media?.type?.startsWith("image/")&&<Button type="button" size="sm" variant="outline" onClick={()=>openPreview(row.Media,undefined,row["Asset lock"]==="Approved")}><ImageIcon/> Gambar</Button>}
            {data.canEdit&&<Button type="button" size="icon" variant="ghost" aria-label={"Edit aset "+row["Nama aset"]} title="Edit aset"
                disabled={busy} onClick={event=>openEditor(event,"Asset",row)}><Pencil/></Button>}
            {(data.canEdit||data.canComment)&&<Button type="button" size="icon" variant="ghost" aria-label="Beri komentar" title="Beri komentar"
                disabled={busy} onClick={()=>{setError("");setCommentDraft({record:row,value:""});}}><MessageSquare/></Button>}
          </div></TableCell>:<TableCell><div className="flex flex-wrap gap-2">
            {mediaButton(row[primaryFile[kind]],kind==="Asset"?"Tampilkan media":"Tampilkan video")}
            {mediaButton(row.Sampul,"Lihat sampul")}
            {data.canEdit&&<Button size="sm" variant="outline" onClick={event=>openEditor(event,kind,row)}><Pencil/>Edit</Button>}

          </div></TableCell>}
          {kind==="Asset"&&<TableCell className="w-16 text-center">{(()=>{
            const presentation=assetLockPresentation(row["Asset lock"]);
            const StatusIcon=presentation.state==="locked"?LockKeyhole:presentation.state==="rejected"?CircleX:Clock3;
            const history=assetCommentHistory(row.Catatan);
            return <Popover><PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className={`h-11 w-11 ${presentation.tone}`}
                aria-label={presentation.label+(history?" · Lihat riwayat komentar":"")} title={presentation.label}>
                <StatusIcon className="size-5" aria-hidden="true"/>
              </Button>
            </PopoverTrigger><PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
              <PopoverTitle>{presentation.label}</PopoverTitle>
              <PopoverDescription>{row["Nama aset"]}</PopoverDescription>
              {history?<section className="mt-3 border-t border-border pt-3"><h4 className="mb-2 text-sm font-medium">Riwayat komentar</h4><p className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm">{history}</p></section>:<p className="mt-3 text-sm text-muted-foreground">Belum ada komentar.</p>}
            </PopoverContent></Popover>;
          })()}</TableCell>}
        </TableRow>)}</TableBody></Table>}
      {kind==="Asset"&&<div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
          Menampilkan {assetResult.start}–{assetResult.end} dari {assetResult.total} aset · 15 per halaman
        </p>
        <ErpPagination page={assetResult.page} pages={assetResult.pages} onPageChange={goToAssetPage} label="Halaman daftar aset"/>
      </div>}
      </>}
    </section>}
    {bulkOpen&&characterAssetType&&<Dialog open onOpenChange={open=>{if(!bulkBusy){setBulkOpen(open);if(!open){setBulkFile(null);setBulkMediaFiles([]);setBulkError("");setBulkProgress("");}}}}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Tambah Bulk Character</DialogTitle>
          <DialogDescription>Impor maksimal 200 karakter dari workbook Excel dan pasangkan berkasnya berdasarkan nama file.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={importBulkCharacters}>
          <Button type="button" variant="outline" asChild className="w-fit"><a href="/templates/skydio-character-template.xlsx" download>
            <FileSpreadsheet/> Download template
          </a></Button>
          <label className="grid gap-2 text-sm font-medium">Upload Excel File (.xlsx)
            <Input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={bulkBusy}
              onChange={event=>setBulkFile(event.target.files?.[0]||null)}/>
          </label>
          <label className="grid gap-2 text-sm font-medium">Upload Profile Picture dan Character Sheet
            <Input type="file" multiple disabled={bulkBusy} onChange={event=>setBulkMediaFiles(Array.from(event.target.files||[]))}/>
            <span className="text-xs font-normal text-muted-foreground">Pilih semua berkas yang dirujuk pada template. Nama berkas harus cocok; Character Sheet wajib, Profile Picture opsional.</span>
          </label>
          {bulkProgress&&<p role="status" className="text-sm text-muted-foreground">{bulkProgress}</p>}
          {bulkError&&<p role="alert" className="whitespace-pre-line text-sm text-destructive">{bulkError}</p>}
          <footer className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={bulkBusy} onClick={()=>setBulkOpen(false)}>Batal</Button>
            <Button type="submit" disabled={bulkBusy||!bulkFile}>{bulkBusy?"Mengimpor…":"Impor karakter"}</Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>}
    {voiceBulkOpen&&voiceOverAssetType&&<Dialog open onOpenChange={open=>{if(!voiceBulkBusy){setVoiceBulkOpen(open);if(!open){setVoiceBulkFile(null);setVoiceBulkMediaFiles([]);setVoiceBulkError("");setVoiceBulkProgress("");}}}}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Tambah Bulk Voice Over</DialogTitle>
          <DialogDescription>Cocokkan setiap file audio dengan Nama Character atau peran VO/CAST dari arsip proyek.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={importBulkVoiceOvers}>
          <Button type="button" variant="outline" asChild className="w-fit"><a href="/templates/skydio-voiceover-template.xlsx" download>
            <FileSpreadsheet/> Download template
          </a></Button>
          <label className="grid gap-2 text-sm font-medium">Upload Excel File (.xlsx)
            <Input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={voiceBulkBusy}
              onChange={event=>setVoiceBulkFile(event.target.files?.[0]||null)}/>
          </label>
          <label className="grid gap-2 text-sm font-medium">Upload file Voice Over
            <Input type="file" accept="audio/*,.mp3,.wav,.aac,.ogg,.m4a,.flac" multiple disabled={voiceBulkBusy}
              onChange={event=>setVoiceBulkMediaFiles(Array.from(event.target.files||[]))}/>
            <span className="text-xs font-normal text-muted-foreground">Nama file harus cocok dengan template. Pilih file audio saja.</span>
          </label>
          {voiceBulkProgress&&<p role="status" className="text-sm text-muted-foreground">{voiceBulkProgress}</p>}
          {voiceBulkError&&<p role="alert" className="whitespace-pre-line text-sm text-destructive">{voiceBulkError}</p>}
          <footer className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={voiceBulkBusy} onClick={()=>setVoiceBulkOpen(false)}>Batal</Button>
            <Button type="submit" disabled={voiceBulkBusy||!voiceBulkFile}>{voiceBulkBusy?"Mengimpor…":"Impor Voice Over"}</Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>}
    {draft&&!confirm&&<ProjectRecordEditor tab={draft.kind}
      title={voiceOverEditor?(draft.existing?"Edit Voice Over":"Tambah Voice Over"):characterEditor?(draft.existing?"Edit Character":"Tambah Character"):structuredVisualEditor?(draft.existing?"Edit ":"Tambah ")+visualAssetModels[draft.values.Subkategori]:(draft.existing?"Edit ":"Tambah ")+titles[draft.kind]}
      description={voiceOverEditor?(standaloneVoiceRole?"Aset suara sesuai kode peran naskah.":"Pilih Character atau peran suara yang menjadi acuan file Voice Over."):draft.description}
      fields={voiceOverEditor?(standaloneVoiceRole?voiceOverCharacterFields.filter(([name])=>name!=="Nama Character"):voiceOverCharacterFields):characterEditor?characterAssetFields:draft.kind==="Asset"?standardAssetCreateFields:studioFields(draft.kind)}
      requiredFields={draft.kind==="Asset"?["Nama aset","Media",...(voiceOverEditor&&!standaloneVoiceRole?["Nama Character"]:[])]:required[draft.kind]} readOnlyFields={draft.kind==="Episode"?["Episode"]:draft.kind==="Asset"?["Versi"]:[]} draft={draft.values} update={update} options={options} busy={busy} error={error}
      notice={uploadProgress|| (busy?"Menyimpan perubahan…":undefined)}
      mediaOptions={voiceOverEditor?{...fileAccept,Media:"audio/*,.mp3,.wav,.aac,.ogg,.m4a,.flac"}:fileAccept}
      fieldLabels={draft.kind==="Asset"&&!characterEditor?{...fieldLabels,"Profile Character":"Profil","Prompt Character":"Prompt",Media:voiceOverEditor?"Upload Voice Over":assetUploadLabels[draft.values.Subkategori]||"Upload media"}:fieldLabels}
      save={save} close={()=>{setDraft(null);setError("");}} openMedia={openPreview} restoreFocus={trigger.current}
      onRemove={draft.existing&&draft.kind===kind&&!['Storyline','Scene'].includes(draft.kind)?()=>{setError("");setConfirm({record:draft.values});}:undefined}/>}
    {commentDraft&&<Dialog open onOpenChange={open=>{if(!open&&!busy){setCommentDraft(null);setError("");}}}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Komentar aset</DialogTitle>
          <DialogDescription>{commentDraft.record["Nama aset"]}</DialogDescription></DialogHeader>
        <label className="grid gap-2 text-sm font-medium">Komentar
          <textarea className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={commentDraft.value} onChange={event=>setCommentDraft(current=>({...current,value:event.target.value}))}
            maxLength={20000} placeholder="Tulis komentar untuk aset ini…"/>
        </label>
        {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={()=>setCommentDraft(null)}>Batal</Button>
          <Button type="button" disabled={busy||!commentDraft.value.trim()} onClick={saveAssetComment}>{busy?"Menyimpan…":"Simpan komentar"}</Button>
        </div>
      </DialogContent>
    </Dialog>}
    {confirm&&<AlertDialog open onOpenChange={open=>{if(!open&&!busy){setConfirm(null);setError("");}}}>
      <AlertDialogContent><AlertDialogHeader>
        <AlertDialogTitle>{confirm.unlink?"Hapus video dari plot?":"Hapus catatan ini?"}</AlertDialogTitle>
        <AlertDialogDescription>Catatan akan diperbarui pada proyek ini. Berkas di penyimpanan tetap disimpan.</AlertDialogDescription>
      </AlertDialogHeader>
      {error&&<p role="alert">{error}</p>}
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
        <Button variant="destructive" disabled={busy} onClick={()=>mutate(confirm.unlink?"save":"delete",
          confirm.unlink?{...confirm.record,Video:null}:confirm.record)}><Trash2/>Hapus</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
    {textPreview&&<Dialog open onOpenChange={open=>{if(!open)setTextPreview(null);}}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{textPreview.title}</DialogTitle><DialogDescription>{textPreview.episode}</DialogDescription></DialogHeader>
        <div className="whitespace-pre-wrap break-words text-sm leading-7">{textPreview.content}</div>
      </DialogContent>
    </Dialog>}
    {preview&&<AssetMediaGallery preview={preview} assets={kind==="Asset"?found:data.rows.Asset} onOpen={openPreview} onClose={()=>setPreview(null)}
      canApprove={data.canApprove||data.canEdit} canComment={data.canEdit||data.canComment} busy={busy}
      onComment={asset=>{setPreview(null);setError("");setCommentDraft({record:asset,value:""});}}
      onReview={(asset,status)=>mutate("review",{id:asset.id,"Asset lock":status})}/>}

  </div>;
}
