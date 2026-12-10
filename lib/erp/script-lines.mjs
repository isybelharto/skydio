const segmenter=new Intl.Segmenter("id",{granularity:"sentence"});
const abbreviation=/\b(?:Dr|Prof|Mr|Mrs|Ms|Sdr|Bpk|No|PT|CV|dll|dsb)\.$/i;

export function formatScriptLines(text){
  return String(text??"").split(/[\r\n]+/).flatMap(raw=>{
    const paragraph=raw.replace(/[\t ]+/g," ").trim();
    if(!paragraph)return [];
    // Scene slugs and cast cues are labels, including abbreviations such as DR. and V.O.
    if(/^SC\d{3}\b/.test(paragraph)||(/\[[A-Z0-9-]+\]/.test(paragraph)&&paragraph===paragraph.toUpperCase()))return [paragraph];
    const lines=[];
    for(const {segment} of segmenter.segment(paragraph)){
      const sentence=segment.trim();
      if(!sentence)continue;
      if(lines.length&&abbreviation.test(lines.at(-1)))lines[lines.length-1]+=" "+sentence;
      else lines.push(sentence);
    }
    return lines;
  }).join("\n");
}
