// Production provenance remains in Catatan; only discussion is rendered as history.
const metadata=/^\[(?:BIBLE V4|PENEMPATAN FIGURAN ERP)\]\s*$/m;
const timestamp=/^\[[^\]\n]*\bWIB\]\s*/gm;
export function assetCommentHistory(value){
 const notes=String(value||'').trim();
 if(!notes)return '';
 const starts=[...notes.matchAll(timestamp)].map(match=>match.index);
 const clean=part=>part.split(metadata)[0].trim();
 const parts=[];
 const prefix=clean(notes.slice(0,starts[0]??notes.length));
 if(prefix&&!/^(?:Jenis:\s*Figuran|EPISODE\s+\d|Sumber:)/i.test(prefix))parts.push(prefix);
 for(let i=0;i<starts.length;i++){
  const comment=clean(notes.slice(starts[i],starts[i+1]??notes.length));
  if(comment)parts.push(comment);
 }
 return parts.join('\n\n');
}
