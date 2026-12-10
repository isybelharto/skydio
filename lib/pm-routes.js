import { modules } from './erp-model';

const slug = name => name.toLowerCase().replaceAll(' ', '-');

export const pmSubpages = {
  operations: ['agenda', 'hak akses'],
  marketing: modules.marketing.kinds,
};

export function pmPath(key, subpage) {
  return '/pm/' + slug(modules[key].label) + '/' + (subpage ? slug(subpage) + '/' : '');
}

export function readPmRoute(parts) {
  const [moduleSlug, subSlug] = parts;
  const key = Object.keys(modules).find(k => slug(modules[k].label) === moduleSlug);
  if (!key || parts.length > 2) return null;
  const subpage = pmSubpages[key]?.find(name => slug(name) === subSlug);
  if (subSlug && !subpage) return null;
  return { key, subpage: subpage || '' };
}
