"use client";
import {useRef} from 'react';
import {ChevronLeft,ChevronRight,Check,X,MessageSquare} from 'lucide-react';
import {Button} from '../ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '../ui/dialog';
import {assetCommentHistory} from '@/lib/erp/asset-comment-history.mjs';
import {assetLockPresentation} from '@/lib/erp/asset-lock-presentation.mjs';
import {imageGallery,galleryIndex,swipeStep} from '@/lib/erp/asset-gallery.mjs';
import styles from './asset-media-gallery.module.css';

export default function AssetMediaGallery({preview,assets,onOpen,onClose,canApprove,canComment,onComment,onReview,busy}){
 const touch=useRef(null),items=imageGallery(assets),index=galleryIndex(items,preview.file),current=items[index],asset=current?.asset;
 const move=step=>{const next=items[index+step];if(index>=0&&next)onOpen(next.file,undefined,next.asset['Asset lock']==='Approved');};
 const image=preview.file.type?.startsWith('image/'),status=assetLockPresentation(asset?.['Asset lock']),history=assetCommentHistory(asset?.Catatan);
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className={styles.dialog}
  style={{width:'min(96vw,1600px)',maxWidth:'none',maxHeight:'96dvh'}}
  onKeyDown={event=>{if(!image||event.target.closest('input,textarea,select,[contenteditable=true]'))return;if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowRight'?1:-1);}}}>
  <DialogHeader className={styles.heading}><DialogTitle>{asset?[asset.Kode,asset['Nama aset']].filter(Boolean).join(' · '):preview.file.name}</DialogTitle><DialogDescription>{image?'Pratinjau gambar · Panah kiri/kanan atau swipe untuk berpindah':'Pratinjau media proyek'}</DialogDescription></DialogHeader>
  <div className={styles.body}>
   <div className={styles.stage} onTouchStart={event=>{if(event.touches.length===1)touch.current={x:event.touches[0].clientX,y:event.touches[0].clientY};else touch.current=null;}}
    onTouchCancel={()=>{touch.current=null;}} onTouchEnd={event=>{const end=event.changedTouches[0];const step=swipeStep(touch.current,end?{x:end.clientX,y:end.clientY}:null);touch.current=null;if(step&&image)move(step);}}>
    {image&&index>=0&&<Button type="button" variant="outline" className={styles.previous} aria-label="Gambar sebelumnya" disabled={index===0||busy} onClick={()=>move(-1)}><ChevronLeft/></Button>}
    {preview.error?<p role="alert">{preview.error}</p>:!preview.url?<p role="status">Memuat media…</p>:image?<img draggable={false} className={styles.image} src={preview.url} alt={asset?[asset.Kode,asset['Nama aset'],current?.field==='Sampul'?'Sampul':'Media'].filter(Boolean).join(' · '):preview.file.name}/>:preview.file.type?.startsWith('video/')?<video className={styles.video} src={preview.url} controls controlsList="nodownload" preload="metadata"/>:preview.file.type?.startsWith('audio/')?<audio src={preview.url} controls controlsList="nodownload" preload="none"/>:<p>Pratinjau tidak tersedia untuk jenis berkas ini.</p>}
    {image&&index>=0&&<Button type="button" variant="outline" className={styles.next} aria-label="Gambar berikutnya" disabled={index===items.length-1||busy} onClick={()=>move(1)}><ChevronRight/></Button>}
   </div>
   {asset&&<aside className={styles.review} aria-label="Review aset"><h3>Asset lock</h3><p className={styles.status}>{status.label}</p>
    {canApprove&&<div className={styles.actions}><Button type="button" variant="outline" disabled={busy||asset['Asset lock']==='Ditolak'} onClick={()=>onReview(asset,'Ditolak')}><X/> Reject</Button><Button type="button" disabled={busy||asset['Asset lock']==='Approved'} onClick={()=>onReview(asset,'Approved')}><Check/> Approve</Button></div>}
    {canComment&&<Button type="button" variant="outline" disabled={busy} onClick={()=>onComment(asset)}><MessageSquare/> Komentar</Button>}
    <h3>Riwayat komentar</h3><p className={styles.history}>{history||'Belum ada komentar.'}</p>
   </aside>}
  </div>
  <footer className={styles.footer}><span role="status" aria-live="polite">{image&&index>=0?`${index+1} / ${items.length} gambar`:preview.file.name}</span>
   {preview.canDownload&&preview.downloadUrl?<Button variant="outline" asChild><a href={preview.downloadUrl} target="_blank" rel="noreferrer" download={preview.file.name||undefined}>Unduh berkas</a></Button>:<span>Unduh tersedia bagi peran yang diizinkan setelah approval.</span>}
  </footer>
 </DialogContent></Dialog>;
}
