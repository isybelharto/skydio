import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const landingRoot = process.env.SKYDIO_LANDING_ROOT ?? 'C:/Users/D/Documents/bell/Skydio';
export const studioRoot = process.env.SKYDIO_STUDIO_ROOT ??
  path.resolve(process.cwd(), '../project-studio-design/.sites-checkout/dist');

const contentDir = process.env.SKYDIO_CONTENT_DIR ?? path.resolve(process.cwd(), '.content');
const contentFile = path.join(contentDir, 'hero.json');
const hero = /<div class="hero-copy">([\s\S]*?)<div class="hero-actions">/;
const title = /<h1 data-id="([^"]*)" data-en="([^"]*)">[^<]*<\/h1>/;
const description = /<p data-id="([^"]*)" data-en="([^"]*)">[^<]*<\/p>/;
const fields = { titleId: 120, titleEn: 120, descriptionId: 500, descriptionEn: 500 };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function validateHero(input) {
  return Object.fromEntries(Object.entries(fields).map(([key, limit]) => {
    const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
    if (!value || value.length > limit) throw new Error('Lengkapi semua kolom sesuai batas karakter.');
    return [key, value];
  }));
}

export async function getLanding() {
  return readFile(path.join(landingRoot, 'index.html'), 'utf8');
}

export async function getPublishedHero() {
  try {
    return validateHero(JSON.parse(await readFile(contentFile, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

export async function getEditorHero() {
  const published = await getPublishedHero();
  if (published) return published;
  const original = (await getLanding()).match(hero)?.[1];
  const headline = original?.match(title);
  const copy = original?.match(description);
  if (!headline || !copy) throw new Error('Bagian hero tidak ditemukan.');
  return { titleId: headline[1], titleEn: headline[2], descriptionId: copy[1], descriptionEn: copy[2] };
}

export async function publishHero(input) {
  const value = validateHero(input);
  const original = (await getLanding()).match(hero)?.[1];
  if (!original || !title.test(original) || !description.test(original)) throw new Error('Bagian hero tidak ditemukan.');
  await mkdir(contentDir, { recursive: true });
  const temporary = path.join(contentDir, randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, contentFile);
  } finally {
    await rm(temporary, { force: true });
  }
  return value;
}

export function applyHero(html, content) {
  return html.replace(hero, (_match, copy) => {
    const updated = copy.replace(title, () => bilingual('h1', content.titleId, content.titleEn))
      .replace(description, () => bilingual('p', content.descriptionId, content.descriptionEn));
    return '<div class="hero-copy">' + updated + '<div class="hero-actions">';
  });
}

function bilingual(tag, id, en) {
  const translation = (text) => escapeHtml('<span>' + escapeHtml(text) + '</span>');
  return `<${tag} data-id="${translation(id)}" data-en="${translation(en)}"><span>${escapeHtml(id)}</span></${tag}>`;
}
