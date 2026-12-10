import { load } from 'cheerio';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { applyHero, getPublishedHero, landingRoot } from './landing-content.js';

export const pages = {
  home: { title: 'Beranda', file: 'index.html', href: '/' },
  portfolio: { title: 'Portfolio', file: 'portfolio.html', href: '/portfolio.html' },
  'model-bisnis': { title: 'Model Bisnis', file: 'model-bisnis.html', href: '/model-bisnis.html' },
  pricing: { title: 'Harga', file: 'pricing.html', href: '/pricing.html' },
  faq: { title: 'FAQ', file: 'faq.html', href: '/faq.html' },
};

const contentDir = process.env.SKYDIO_CONTENT_DIR ?? path.resolve(process.cwd(), '.content');
const selector = 'main [data-id][data-en], main h1, main h2, main h3, main p, main summary';
const limit = 2000;

function parsePage(html) {
  const $ = load(html);
  const entries = [];
  const occurrences = new Map();
  $(selector).each((_index, node) => {
    const el = $(node);
    const bilingual = el.attr('data-id') !== undefined && el.attr('data-en') !== undefined;
    if (el.parents('[data-id][data-en]').length || el.find('[data-id][data-en]').length) return;
    if (el.children().toArray().some((child) => !bilingual || !['br', 'span'].includes(child.tagName))) return;
    const text = el.text().trim();
    const normalize = (value) => load(value.replace(/<br\s*\/?\s*>/gi, ' '), {}, false).root().text().trim();
    const id = bilingual ? normalize(el.attr('data-id')) : text;
    const en = bilingual ? normalize(el.attr('data-en')) : '';
    if (!id || id.length > limit || en.length > limit) return;
    const fingerprint = createHash('sha256').update(JSON.stringify([node.tagName, id, en])).digest('hex').slice(0, 24);
    const count = (occurrences.get(fingerprint) ?? 0) + 1;
    occurrences.set(fingerprint, count);
    entries.push({ el, key: fingerprint + '-' + count, tag: node.tagName, id, en, bilingual });
  });
  return { $, entries };
}

async function source(page) {
  const html = (await readFile(path.join(landingRoot, pages[page].file), 'utf8'))
    .replace(/<a\b[^>]*\bhref=["'](?:\/|\.\/)?investment\.html["'][^>]*>[\s\S]*?<\/a>/gi, '');
  const hero = page === 'home' ? await getPublishedHero() : null;
  return hero ? applyHero(html, hero) : html;
}

async function published(page) {
  try {
    return JSON.parse(await readFile(path.join(contentDir, 'page-' + page + '.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

export async function editPage(page) {
  const [html, overrides] = await Promise.all([source(page), published(page)]);
  const { entries } = parsePage(html);
  return entries.map(({ el, ...entry }) => ({ ...entry, ...overrides[entry.key] }));
}

export async function publishPage(page, edits) {
  if (!edits || typeof edits !== 'object' || Array.isArray(edits)) return null;
  const { entries } = parsePage(await source(page));
  const valid = new Map(entries.map((entry) => [entry.key, entry]));
  const updates = Object.entries(edits);
  if (!updates.length || updates.some(([key, value]) => {
    const entry = valid.get(key);
    return !entry || !validText(value?.id) || (entry.bilingual && !validText(value?.en));
  })) return null;
  const overrides = await published(page);
  for (const [key, value] of updates) {
    const entry = valid.get(key);
    const id = value.id.trim();
    const en = entry.bilingual ? value.en.trim() : '';
    if (id === entry.id && en === entry.en) delete overrides[key];
    else overrides[key] = { id, en };
  }
  await mkdir(contentDir, { recursive: true });
  const temporary = path.join(contentDir, randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(overrides, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, path.join(contentDir, 'page-' + page + '.json'));
  } finally {
    await rm(temporary, { force: true });
  }
  return editPage(page);
}

function validText(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit;
}

export async function renderPage(page) {
  const [html, overrides] = await Promise.all([source(page), published(page)]);
  if (!Object.keys(overrides).length) return html;
  const { $, entries } = parsePage(html);
  for (const entry of entries) {
    const content = overrides[entry.key];
    if (!content) continue;
    entry.el.text(content.id);
    if (entry.bilingual) {
      const span = (text) => $('<span></span>').text(text).toString();
      entry.el.attr('data-id', span(content.id)).attr('data-en', span(content.en));
    }
  }
  return $.html();
}
