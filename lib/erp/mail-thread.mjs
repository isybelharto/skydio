export const THREAD_LIMITS = Object.freeze({messages:12, rounds:3, ids:24, previewBytes:160*1024, totalBytes:3*1024*1024});
export const quoteImap = value => '"' + String(value).replace(/["\\]/g,'\\$&') + '"';
export function messageIds(value) {
  const source = Array.isArray(value) ? value.join(' ') : String(value || '');
  return [...new Set(source.match(/<[^<>\s\x00-\x1f\x7f]{1,250}>/g) || [])].slice(-THREAD_LIMITS.ids);
}
export function relatedMessage(message, known) {
  return [message.messageId,...message.references,...message.inReplyTo].some(id => known.has(id));
}
export function threadSearch(ids) {
  const terms = [...ids].slice(-THREAD_LIMITS.ids).flatMap(id => ['Message-ID','In-Reply-To','References'].map(header => `HEADER ${header} ${quoteImap(id)}`));
  return terms.reduceRight((tail,term) => tail ? `OR ${term} ${tail}` : term,'');
}
export function searchUids(result, limit=20) {
  return (result.lines || []).find(line=>line.startsWith('* SEARCH'))?.slice(8).trim().split(/\s+/).filter(id=>/^[1-9]\d{0,9}$/.test(id)).sort((a,b)=>Number(b)-Number(a)).slice(0,limit) || [];
}
export function sentFolder(result) {
  const folders = [];
  for (const line of result.lines || []) {
    const match = line.match(/^\* LIST \(([^)]*)\) (?:NIL|"(?:[^"\\]|\\.)*") (.+)$/i);
    if (!match || /\\Noselect\b/i.test(match[1])) continue;
    let name;
    if (/^\{\d+\}$/.test(match[2])) name = result.literals?.find(item=>item.context===line)?.value;
    else if (/^"(?:[^"\\]|\\.)*"$/.test(match[2])) name = match[2].slice(1,-1).replace(/\\(.)/g,'$1');
    else if (/^[^\s\x00-\x1f]+$/.test(match[2])) name = match[2];
    if (name && !/[\r\n\0]/.test(name) && name.length <= 512) folders.push({name,special:/\\Sent\b/i.test(match[1])});
  }
  return folders.find(item=>item.special)?.name || folders.find(item=>/^(?:INBOX[./])?(?:Sent|Sent Items|Sent Messages)$/i.test(item.name))?.name || null;
}
