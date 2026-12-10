const collator=new Intl.Collator("id-ID",{numeric:true,sensitivity:"base"});
export const scenePageSize=20;
export function sceneTableRows(data,{query="",episode=""}={}){
  const episodes=new Map((data?.Episode||[]).map(row=>[row.id,row]));
  const plots=new Map((data?.Storyline||[]).map(row=>[row.id,row]));
  const needle=query.trim().toLocaleLowerCase("id-ID");
  return (data?.Scene||[]).map(scene=>{
    const unit=episodes.get(scene.Episode),plot=plots.get(scene.Plot);
    const episodeLabel=unit?["Episode "+unit.Episode,unit.Judul].filter(Boolean).join(" · "):"Episode tidak ditemukan";
    const plotLabel=plot?[plot["Kode plot"],plot.Act].filter(Boolean).join(" · ")||"Plot tanpa judul":"Plot tidak ditemukan";
    return {...scene,episodeLabel,plotLabel,episodeNumber:unit?.Episode||""};
  }).filter(row=>(!episode||row.Episode===episode)&&(!needle||
    [row["Kode scene"],row["Judul scene"],row.Scenario,row.Timecode,row.episodeLabel,row.plotLabel]
      .some(value=>String(value||"").toLocaleLowerCase("id-ID").includes(needle))))
    .sort((a,b)=>collator.compare(a.episodeNumber,b.episodeNumber)||collator.compare(a["Kode scene"]||"",b["Kode scene"]||"")||collator.compare(a.id,b.id));
}
export function scenePage(rows,requestedPage){
  const pages=Math.max(1,Math.ceil(rows.length/scenePageSize));
  const page=Math.min(pages,Math.max(1,Number.isSafeInteger(requestedPage)?requestedPage:1));
  return {page,pages,rows:rows.slice((page-1)*scenePageSize,page*scenePageSize),
    start:rows.length?(page-1)*scenePageSize+1:0,end:Math.min(page*scenePageSize,rows.length),total:rows.length};
}
