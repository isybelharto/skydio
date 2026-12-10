const text=value=>typeof value==='string'?value:'';
const normalized=value=>text(value).replace(/\s+/g,' ').trim();
const ids=value=>Array.isArray(value)?value:typeof value==='string'&&value?[value]:[];

export function separateShotDialogue(shot){
  const prompt=text(shot.prompt),dialogue=text(shot.dialogue).trim();
  if(!dialogue)return {...shot,prompt,dialogue};
  const at=prompt.lastIndexOf(dialogue);
  if(at>=0&&!prompt.slice(at+dialogue.length).trim())return {...shot,prompt:prompt.slice(0,at).trimEnd(),dialogue};
  // Older imports may wrap dialogue lines differently. Only remove an exact
  // whitespace-normalized suffix, never a loosely matched prose passage.
  const marker=/\n(?=[A-Z][A-Z .()'’\-]*\s*\[(?:GT-|EP\d{2}-|VO-))/g;
  for(const match of prompt.matchAll(marker)){
    if(normalized(prompt.slice(match.index))===normalized(dialogue))return {...shot,prompt:prompt.slice(0,match.index).trimEnd(),dialogue};
  }
  return {...shot,prompt,dialogue};
}

export function dialogueVoiceAssets(dialogue,assets=[]){
  const refs=[...new Set([...text(dialogue).matchAll(/\[([A-Z][A-Z0-9-]+)\]/g)].map(match=>match[1]))];
  return refs.map(code=>{
    const character=assets.find(asset=>asset.Kode===code&&(asset.Subkategori==='Character Sheet'||(asset.Kategori==='Aset Audio'&&asset.Subkategori==='Voice Over & Dialogue'&&/^(?:VO|CAST)-/.test(asset.Kode||''))));
    const audio=assets.filter(asset=>asset.Kategori==='Aset Audio'&&asset.Subkategori==='Voice Over & Dialogue');
    const linked=new Set(ids(character?.['Voice Over']));
    const voices=audio.filter(asset=>asset.Kode===code||linked.has(asset.id)||
      (character&&[character.id,character.Kode,character['Nama aset']].some(value=>value&&asset['Nama Character']===value)));
    const position=text(dialogue).indexOf('['+code+']');
    const speaker=text(dialogue).slice(Math.max(0,position-100),position).match(/([A-Z][A-Z .()'’\-]+)\s*$/)?.[1]?.trim();
    return {code,name:character?.['Nama aset']||speaker||code,characterId:character?.id||null,voices};
  });
}
