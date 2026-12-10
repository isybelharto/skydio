"use client";

import { useEffect, useRef, useState } from "react";
import { File, Play, RefreshCw } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import styles from "./MarketingMediaPreview.module.css";

export default function MarketingMediaPreview({row,variant="compact"}) {
  const [open,setOpen]=useState(false);
  const [visible,setVisible]=useState(false);
  const [failed,setFailed]=useState(false);
  const [playbackError,setPlaybackError]=useState(false);
  const [aspectRatio,setAspectRatio]=useState(16/9);
  const [version,setVersion]=useState(0);
  const container=useRef(null);
  const video=/^video\/(mp4|webm|quicktime)$/.test(row.mime_type||"");
  const image=/^image\/(jpeg|png|webp)$/.test(row.mime_type||"");
  const url="/api/erp-marketing?"+new URLSearchParams({file:row.id,preview:"1",v:String(version)});
  const download="/api/erp-marketing?file="+encodeURIComponent(row.id);
  useEffect(()=>{
    if(!container.current)return;
    if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'100px'});
    observer.observe(container.current);return()=>observer.disconnect();
  },[]);
  if(!video&&!image)return <span className={variant==="gallery"?styles.documentPoster:styles.document}><File aria-hidden="true"/><span>Dokumen</span></span>;
  return <>
    <button ref={container} type="button" className={variant==="gallery"?styles.poster:styles.thumbnail} style={variant==="gallery"?{aspectRatio}:undefined} aria-label={(video?'Putar video ':'Lihat gambar ')+row.title} onClick={()=>{setPlaybackError(false);setOpen(true);}}>
      {visible&&!failed&&(video?<video src={url+'#t=0.1'} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" onLoadedMetadata={event=>{const media=event.currentTarget;if(media.videoWidth&&media.videoHeight)setAspectRatio(media.videoWidth/media.videoHeight);}} onError={()=>setFailed(true)}/>:<img src={url} alt="" loading="lazy" onLoad={event=>{const media=event.currentTarget;if(media.naturalWidth&&media.naturalHeight)setAspectRatio(media.naturalWidth/media.naturalHeight);}} onError={()=>setFailed(true)}/>)}
      {video&&<span className={styles.play}><Play aria-hidden="true" fill="currentColor"/></span>}
      {failed&&<span className={styles.fallback}>{video?'Putar video':'Lihat gambar'}</span>}
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className={styles.dialog}>
        <DialogHeader><DialogTitle>{row.title}</DialogTitle><DialogDescription>{row.file_name}</DialogDescription></DialogHeader>
        {open&&(video?<video key={version} className={styles.player} src={url} controls playsInline preload="metadata" onError={()=>setPlaybackError(true)} aria-label={'Video '+row.title}/>:<img key={version} className={styles.image} src={url} alt={row.title} onError={()=>setPlaybackError(true)}/>)}
        {playbackError&&<p role="alert">Media belum dapat diputar atau formatnya tidak didukung browser. Coba muat ulang atau unduh file.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={()=>{setPlaybackError(false);setFailed(false);setVersion(value=>value+1);}}><RefreshCw aria-hidden="true"/>Muat ulang media</Button>
          <Button asChild variant="outline"><a href={download}>Unduh file</a></Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
