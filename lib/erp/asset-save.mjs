const canonical=value=>JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
const same=(a,b)=>canonical(a)===canonical(b);
export function mergeAssetChanges(base,proposed,latest){
 if(!base){
  if(latest&&!Object.keys(proposed).every(key=>same(proposed[key],latest[key])))throw Error('ID aset sudah digunakan. Buka ulang form tambah aset.');
  return latest||proposed;
 }
 if(!latest)throw Error('Aset ini sudah dihapus. Isian dan berkas unggahan tetap ada di form.');
 const result={...latest};
 for(const key of Object.keys(proposed)){
  if(key==='id'||same(proposed[key],base[key]))continue;
  if(!same(latest[key],base[key])&&!same(latest[key],proposed[key]))throw Error('Isian '+key+' pada aset ini berubah di sesi lain. Periksa perubahan sebelum menyimpan; berkas tidak perlu diunggah ulang.');
  result[key]=proposed[key];
 }
 return result;
}
export async function saveAssetWithRevision({base,record,revision,read,write,onRefresh}){
 let candidate=record,currentRevision=revision;
 for(let attempt=0;attempt<3;attempt++){
  try{return await write(candidate,currentRevision);}catch(error){
   if(error.status!==409||attempt===2)throw error;
   const latest=await read();onRefresh?.(latest);
   candidate=mergeAssetChanges(base,record,latest.rows.Asset.find(row=>row.id===record.id));
   currentRevision=latest.revision;
  }
 }
}
