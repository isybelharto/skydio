const marker='[PENEMPATAN FIGURAN ERP]';
export function figuranEpisode(code){
  return /^EP\d{2}-F\d{2}$/.test(code||'')?Number(code.slice(2,4)):null;
}
export function episodeFiguran(episode,assets=[]){
  if(!episode)return [];
  const number=Number(episode.Episode??episode.title);
  const refs=new Set(Array.isArray(episode['Asset Character Sheet'])?episode['Asset Character Sheet']:[]);
  return assets.filter(asset=>refs.has(asset.id)&&figuranEpisode(asset.Kode)===number)
    .sort((a,b)=>a.Kode.localeCompare(b.Kode));
}
export function figuranPlacement(asset){
  const episode=figuranEpisode(asset?.Kode);
  if(episode===null)return null;
  const at=String(asset.Catatan||'').lastIndexOf(marker);
  if(at<0)return null;
  const block=asset.Catatan.slice(at+marker.length);
  const status=block.match(/^Status: (.+)$/m)?.[1]?.trim();
  if(!['Terhubung','Belum cocok'].includes(status))return null;
  const sceneLine=block.match(/^Scene: (.+)$/m)?.[1]||'';
  return {linked:status==='Terhubung',status,episode,
    scenes:[...new Set(sceneLine.match(/GT-EP\d{2}-SC\d{3}/g)||[])].filter(code=>Number(code.slice(5,7))===episode),
    shot:block.match(/^Shot: (SH\d{3})$/m)?.[1]||'',reason:block.match(/^Alasan: (.+)$/m)?.[1]||''};
}
