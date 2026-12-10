export const operationTaskKinds = ["Epic", "Story", "Task"];
export const operationTaskStatuses = ["Backlog", "In progress", "In review", "Done"];
export const operationTaskPriorities = ["Low", "Medium", "High", "Urgent"];

export function taskNoteParts(text = "") {
  const parts = [];
  let offset = 0;
  const links = /\[([^\]\r\n]+)\]\((https?:\/\/[^\s<>]+?)\)|https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi;
  for (const match of text.matchAll(links)) {
    const address = match[2] || match[0].replace(/[.,;:!?\])}]+$/, "");
    let url;
    try { url = new URL(/^www\./i.test(address) ? "https://" + address : address); } catch { continue; }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) continue;
    if (offset < match.index) parts.push({ text: text.slice(offset, match.index) });
    parts.push({ text: match[1] || address, href: url.href });
    offset = match.index + (match[2] ? match[0].length : address.length);
  }
  if (offset < text.length) parts.push({ text: text.slice(offset) });
  return parts;
}
