const collator=new Intl.Collator('id-ID',{numeric:true,sensitivity:'base'});
export function assetCodeGroup(code){
 const normalized=String(code||'').trim().toUpperCase();
 if(!normalized)return '__uncoded';
 if(/^VO-DLG(?:-|$)/.test(normalized))return 'VO-DLG';
 return normalized.replace(/^GT-/,'').split('-')[0];
}
export function assetCodeOptions(rows){
 return [...new Set(rows.map(row=>assetCodeGroup(row.Kode)))].sort((a,b)=>a==='__uncoded'?1:b==='__uncoded'?-1:collator.compare(a,b));
}
export function filterAssetCodes(rows,group='',characterSheet=false){
 const result=rows.filter(row=>!group||assetCodeGroup(row.Kode)===group);
 if(characterSheet)result.sort((a,b)=>{
  const main=row=>/^GT-CHAR-/i.test(String(row.Kode||'').trim())?0:1;
  return main(a)-main(b)||collator.compare(a.Kode||'\uffff',b.Kode||'\uffff')||collator.compare(a['Nama aset']||'',b['Nama aset']||'')||collator.compare(a.id,b.id);
 });
 return result;
}
