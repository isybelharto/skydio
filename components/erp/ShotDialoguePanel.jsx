"use client";
import {useEffect,useState} from 'react';
import {Copy,Download,Link2,RefreshCw} from 'lucide-react';
import {Button} from '../ui/button';
import {NativeSelect} from '../ui/native-select';
import {activeAudio,dialogueAudioPrompt,dialoguesForShot,linkDialogueToShot} from '@/lib/erp/dialogue-display.mjs';
import {projectRelationHref} from '@/lib/erp/dialogue-links.mjs';
import styles from './shot-dialogues.module.css';
async function request(url,body,signal){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||'Dialog Shot belum dapat dimuat.');return result;}
function DialogueAudio({project,media,allowed}){
 const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{setResult(null);setError('');},[media.id,media.status,allowed]);
 async function play(){setBusy(true);try{setResult(await request('/api/erp-project-studio?dialogues=1&project='+encodeURIComponent(project)+'&media='+media.id));}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <div className={styles.audio}>{result?.url?<audio src={result.url} controls controlsList="nodownload" preload="none"/>:<Button type="button" size="sm" variant="outline" disabled={busy} onClick={play}>{busy?'Memuat…':'Putar MP3 · T'+media.take}</Button>}<span>{Number(media.duration).toFixed(1)} dtk · {media.status}</span>{allowed&&result?.canDownload&&result.downloadUrl&&<Button variant="outline" size="sm" asChild><a href={result.downloadUrl} download={media.file.name}><Download/>Unduh MP3</a></Button>}{error&&<p role="alert">{error}</p>}</div>;
}
export default function ShotDialoguePanel({project,sceneId,shotId,shotCode,shotRevision,canEdit}){
 const endpoint='/api/erp-project-studio?dialogues=1&project='+encodeURIComponent(project)+'&scene='+encodeURIComponent(sceneId);
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[selected,setSelected]=useState(''),[copied,setCopied]=useState('');
 async function reload(){setLoading(true);try{setData(await request(endpoint));setError('');}catch(e){setError(e.message);}finally{setLoading(false);}}
 useEffect(()=>{const controller=new AbortController();setLoading(true);setData(null);setSelected('');request(endpoint,undefined,controller.signal).then(result=>{setData(result);setError('');}).catch(e=>{if(e.name!=='AbortError')setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[endpoint,shotRevision]);
 useEffect(()=>{setSelected('');setCopied('');},[shotId]);
 const {linked,available}=dialoguesForShot(data?.rows||[],sceneId,shotId);
 const persisted=!!data?.shotOptions?.some(row=>row.id===shotId&&row.sceneId===sceneId);
 async function link(){const row=available.find(row=>row.id===selected);if(!row||!persisted)return;setBusy(true);try{await request(endpoint,linkDialogueToShot(row,sceneId,shotId));setSelected('');await reload();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function copy(row){try{await navigator.clipboard.writeText(dialogueAudioPrompt(row));setCopied(row.id);}catch{setError('Pilih teks prompt untuk menyalinnya secara manual.');}}
 return <section className={styles.root} aria-label={'Dialog dan ekspresi '+shotCode}>
  <header className={styles.header}><div><h3>Dialog & ekspresi · {shotCode}</h3><p>Terhubung ke Audio → Voice Over & Dialogue. Perubahan teks dan MP3 dibaca dari data dialog yang sama.</p></div><div className={styles.actions}><Button type="button" variant="outline" size="sm" disabled={loading||busy} onClick={reload}><RefreshCw/>Muat ulang dialog</Button><Button asChild variant="outline" size="sm"><a href={'/project?'+new URLSearchParams({project,tab:'asset','asset-group':'audio'})}>Kelola dialog & MP3</a></Button></div></header>
  {error&&<p role="alert" className={styles.error}>{error}</p>}{loading&&!data?<p role="status">Memuat dialog Scene…</p>:!linked.length?<p className={styles.note}>Belum ada dialog yang ditautkan ke {shotCode}. Dialog Scene tidak otomatis digunakan pada semua Shot.</p>:linked.map(row=>{const media=activeAudio(row);return <article key={row.id} className={styles.dialogue}><div className={styles.row}><strong><a className="text-primary underline-offset-4 hover:underline" href={projectRelationHref(project,{dialogue:row.id})}>{row.code}</a> · {row.speaker}</strong><span>{row.speakerCode||'Peran belum dicocokkan'} · {row.voice_type}</span></div><p className={styles.text}>{row.dialogue_text}</p><p className={styles.direction}><strong>Arahan ekspresi:</strong> {row.direction||'Belum diisi'}</p><label className={styles.promptLabel}>Prompt audio<textarea readOnly spellCheck={false} aria-label={'Prompt audio '+row.code} value={dialogueAudioPrompt(row)} rows={Math.min(12,Math.max(6,dialogueAudioPrompt(row).split('\n').length))}/></label><Button type="button" variant="outline" className={styles.copy} size="sm" onClick={()=>copy(row)}><Copy/>{copied===row.id?'Tersalin':'Salin prompt audio'}</Button>{media?<DialogueAudio key={media.id} project={project} media={media} allowed={data.canDownload}/>:<p className={styles.note}>MP3 belum diunggah. Unggah melalui tabel dialog.</p>}</article>;})}
  {!!available.length&&<div className={styles.link}><p>{available.length} dialog lain tersedia pada Scene ini.</p>{canEdit&&data?.canEdit?<><label>Dialog untuk {shotCode}<NativeSelect value={selected} onChange={e=>setSelected(e.target.value)}><option value="">{persisted?"Pilih dialog dari Scene ini":"Simpan Shot terlebih dahulu"}</option>{available.map(row=><option key={row.id} value={row.id}>{row.code} · {row.speaker} · {row.dialogue_text.slice(0,100)}</option>)}</NativeSelect></label><Button type="button" variant="outline" disabled={busy||!selected||!persisted} onClick={link}><Link2/>{busy?'Menautkan…':'Tautkan ke Shot'}</Button></>:<p>Project Manager dapat menentukan dialog yang digunakan Shot ini.</p>}</div>}
 </section>;
}
