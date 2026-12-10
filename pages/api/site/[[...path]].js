import send from 'send';
import { landingRoot, studioRoot } from '../../../lib/landing-content.js';
import { pages, renderPage } from '../../../lib/landing-pages.js';
import { renderPricingScript } from '../../../lib/pricing-catalog.js';
import { renderPortfolio } from '../../../lib/portfolio.js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PmAdminHome, PmAdminNav } from '../../../components/PmAdminWorkspace.jsx';
const landingFiles = new Set([
  'index.html', 'faq.html', 'model-bisnis.html',
  'portfolio.html', 'pricing.html', 'robots.txt', 'site.webmanifest', 'sitemap.xml',
]);
const landingDirs = new Set(['assets', 'css', 'js']);

export const config = { api: { responseLimit: false, bodyParser: false } };

export default async function site(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    return response.status(405).end();
  }
  const segments = request.query.path ?? [];
  if (!Array.isArray(segments) || segments.some((part) =>
    part === '.' || part === '..' || /[\\/\u0000]/.test(part))) return response.status(404).end();
  const studio = segments[0] === 'studio';
  const parts = (studio ? segments.slice(1) : segments);
  if (!parts.length) parts.push('index.html');
  if (!studio && !(parts.length === 1 && landingFiles.has(parts[0])) &&
      !(parts.length > 1 && landingDirs.has(parts[0]))) return response.status(404).end();

  if (studio && parts.length === 1 && parts[0] === 'index.html') {
    const $ = load(await readFile(path.join(studioRoot, 'index.html'), 'utf8'));
    if ($('#superadmin-home').length && $('#superadmin-nav').length) {
      $('#superadmin-home').replaceWith(renderToStaticMarkup(createElement(PmAdminHome)));
      $('#superadmin-nav').replaceWith(renderToStaticMarkup(createElement(PmAdminNav)));
      $('head').append('<link rel="stylesheet" href="/pm-admin.css">');
      $('head').append('<script defer src="/erp-host.js"></script>');
    }
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache');
    return response.status(200).send($.html());
  }

  if (!studio && parts.join('/') === 'js/pricing-catalog.js') {
    response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache');
    return response.status(200).send(await renderPricingScript());
  }
  if (!studio && parts.length === 1 && parts[0] === 'sitemap.xml') {
    const $ = load(await readFile(path.join(landingRoot, 'sitemap.xml'), 'utf8'), { xml: true });
    $('url').filter((_index, entry) => $(entry).find('loc').text().trim() === 'https://skydio.id/investment.html').remove();
    response.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return response.status(200).send($.xml());
  }
  const page = !studio && parts.length === 1 && Object.keys(pages).find((key) => pages[key].file === parts[0]);
  if (page) {
    const content = await renderPage(page);
    const html = (['home', 'portfolio'].includes(page) ? await renderPortfolio(content, page) : content)
      .replace(/<link\b[^>]*\brel=["']icon["'][^>]*>/gi, '')
      .replace(/<\/head>/i, '<link rel="icon" href="/assets/skydio-icon.png" type="image/png"></head>');
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache');
    return response.status(200).send(html);
  }

  return new Promise((resolve) => {
    response.once('finish', resolve);
    response.once('close', resolve);
    send(request, '/' + parts.map(encodeURIComponent).join('/'), {
      root: studio ? studioRoot : landingRoot,
      index: false,
      dotfiles: 'deny',
    }).on('directory', () => response.status(404).end())
      .on('error', (error) => {
        if (error.headers) {
          for (const [name, value] of Object.entries(error.headers)) response.setHeader(name, value);
        }
        response.status(error.statusCode ?? 500).end();
      }).pipe(response);
  });
}
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
