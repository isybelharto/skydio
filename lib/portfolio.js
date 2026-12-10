import { load } from 'cheerio';
import { supabaseRequest } from '../pages/api/landing-admin.js';

export const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const table = '/rest/v1/landing_portfolio';

export async function portfolioRows({ token, filter = '', method = 'GET', body } = {}) {
  const result = await supabaseRequest(table + '?' + filter, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!result.ok) {
    const error = new Error('Database Portfolio belum siap atau akses ditolak.');
    error.missing = result.status === 404;
    throw error;
  }
  return result.json();
}

const endpoint = 'https://kencana.basic.box.cloudeka.id/blazt-pit0nm/';
export const mediaTypes = {
  'image/jpeg': ['jpg', 10 * 1024 ** 2],
  'image/png': ['png', 10 * 1024 ** 2],
  'image/webp': ['webp', 10 * 1024 ** 2],
  'video/mp4': ['mp4', 512 * 1024 ** 2],
  'video/webm': ['webm', 512 * 1024 ** 2],
};

export async function storageRequest({ key, id, media, token }, options) {
  const signed = await supabaseRequest('/functions/v1/portfolio-storage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ method: options.method, key, id, media, length: Number(options.headers?.['Content-Length']) }),
  });
  if (!signed.ok) throw new Error('Portfolio storage unavailable');
  const { url } = await signed.json();
  if (typeof url !== 'string' || !url.startsWith(endpoint)) throw new Error('Invalid storage URL');
  return fetch(url, { ...options, redirect: 'error' });
}

export function portfolioInput(body, previous) {
  const text = (key) => typeof body?.[key] === 'string' ? body[key].trim() : '';
  const title = text('title'), description = text('description'), category = text('category');
  const thumbnail = text('thumbnail'), video = text('video');
  const sort_order = body?.sort_order;
  if (!title || title.length > 120 || description.length > 1000 || !category || category.length > 80 ||
      (!/^portfolio\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(thumbnail) && !(previous?.legacy_source && previous.thumbnail === thumbnail)) ||
      (!/^portfolio\/[a-f0-9-]{36}\.(mp4|webm)$/.test(video) && !(previous?.legacy_source && previous.video === video)) ||
      !Number.isInteger(sort_order) || sort_order < 0 || sort_order > 9999) return null;
  return { title, description, category, thumbnail, video, sort_order, published: body.published === true, featured: body.featured === true };
}

export async function renderPortfolio(html, page) {
  let rows;
  let imported = true;
  const filter = 'published=eq.true&order=sort_order.asc,id.asc' +
    (page === 'home' ? '&featured=eq.true' : '');
  try {
    rows = await portfolioRows({ filter: 'select=id,title,description,category,thumbnail,video,legacy_source&' + filter });
  } catch {
    imported = false;
    try { rows = await portfolioRows({ filter }); }
    catch { return html; }
  }
  const $ = load(html);
  // The explicit legacy_source projection above succeeds only after the legacy import.
  // Once imported, unpublished and deleted rows must not reappear from the HTML.
  const gallery = page === 'home' ? $('#portfolio .project-carousel').first() : $('.portfolio-gallery .project-carousel').first();
  if (!gallery.length) return html;
  if (imported) gallery.empty();
  if (!rows.length) return $.html();
  const grid = $('<div class="managed-portfolio"></div>');
  for (const row of rows) {
    const media = '/api/portfolio?id=' + row.id + '&media=';
    const location = (field) => row.legacy_source && row[field].startsWith('assets/portfolio/')
      ? '/' + row[field].split('/').map(encodeURIComponent).join('/') : media + field;
    const card = $('<article></article>');
    card.append($('<video controls playsinline preload="none"></video>')
      .attr({ src: location('video'), poster: location('thumbnail'), 'aria-label': row.title }));
    card.append($('<p></p>').text(row.category), $('<h3></h3>').text(row.title), $('<p></p>').text(row.description));
    grid.append(card);
  }
  $('head').append('<link rel="stylesheet" href="/portfolio-media.css">');
  if (imported) gallery.replaceWith(grid);
  else gallery.after(grid);
  return $.html();
}
