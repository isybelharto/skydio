import {adminOriginAllowed} from '../../lib/admin-origin';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { portfolioAdminToken } from './landing-admin.js';
import { idPattern, mediaTypes, portfolioInput, portfolioRows, storageRequest } from '../../lib/portfolio.js';

export const config = { api: { bodyParser: false, responseLimit: false } };

async function readInput(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 8192) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks)); } catch { return null; }
}

export default async function portfolio(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const { id, media, upload } = req.query;
  if (id !== undefined && (typeof id !== 'string' || !idPattern.test(id))) return res.status(404).end();
  try {
    if (media && ['GET', 'HEAD'].includes(req.method)) {
      if (!id || !['thumbnail', 'video'].includes(media)) return res.status(404).end();
      const [row] = await portfolioRows({ filter: 'published=eq.true&id=eq.' + id });
      if (!row) return res.status(404).end();
      const key = row[media];
      const type = Object.keys(mediaTypes).find((value) => key.endsWith('.' + mediaTypes[value][0]));
      if (!type) return res.status(404).end();
      const range = req.headers.range;
      if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return res.status(416).end();
      const result = await storageRequest({ id, media }, { method: req.method, headers: range ? { Range: range } : {} });
      if (![200, 206, 416].includes(result.status)) return res.status(502).end();
      for (const name of ['content-length', 'content-range', 'accept-ranges']) {
        const value = result.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      res.setHeader('Content-Type', type);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(result.status);
      if (!result.body || req.method === 'HEAD') return res.end();
      return await pipeline(Readable.fromWeb(result.body), res);
    }

    if (req.method !== 'GET' && !adminOriginAllowed(req)) return res.status(403).end();
    const token = await portfolioAdminToken(req);
    if (!token) return res.status(401).json({ error: 'Masuk ulang sebagai admin.' });
    if (req.method === 'GET') return res.json(await portfolioRows({ token, filter: 'order=sort_order.asc,id.asc' }));
    if (req.method === 'POST' && upload === '1') {
      const type = req.headers['content-type'];
      const length = Number(req.headers['content-length']);
      const spec = Object.hasOwn(mediaTypes, type) && mediaTypes[type];
      if (!spec || !Number.isSafeInteger(length) || length < 1 || length > spec[1]) {
        return res.status(400).json({ error: 'Gunakan JPG, PNG, WebP (maks 10 MB), MP4, atau WebM (maks 512 MB).' });
      }
      const key = 'portfolio/' + randomUUID() + '.' + spec[0];
      const result = await storageRequest({ key, token }, {
        method: 'PUT', body: Readable.toWeb(req), duplex: 'half',
        headers: { 'Content-Type': type, 'Content-Length': String(length) },
      });
      if (!result.ok) return res.status(502).json({ error: 'Cloudeka menolak upload.' });
      return res.status(201).json({ key });
    }
    const method = req.method;
    const filter = id ? 'id=eq.' + id : '';
    if (method === 'DELETE' && id) {
      const rows = await portfolioRows({ token, filter, method });
      return res.status(rows.length ? 204 : 404).end();
    }
    if ((method === 'POST' && !id) || (method === 'PATCH' && id)) {
      const input = await readInput(req);
      const previous = id ? (await portfolioRows({ token, filter }))[0] : undefined;
      if (id && !previous) return res.status(404).json({ error: 'Karya tidak ditemukan.' });
      const body = portfolioInput(input, previous);
      if (!body) return res.status(400).json({ error: 'Lengkapi data karya, thumbnail, dan video.' });
      const changedMedia = ['thumbnail', 'video'].filter((field) => body[field] !== previous?.[field]);
      const objects = await Promise.all(changedMedia.map((field) => storageRequest({ key: body[field], token }, { method: 'HEAD' })));
      if (objects.some((object) => !object.ok)) {
        return res.status(400).json({ error: 'Thumbnail atau video tidak ditemukan di Cloudeka.' });
      }
      const rows = await portfolioRows({ token, filter, method, body });
      return res.status(rows.length ? 200 : 404).json(rows[0] ?? { error: 'Karya tidak ditemukan.' });
    }
    return res.status(405).end();
  } catch (error) {
    if (!res.headersSent) return res.status(503).json({ error: error.message.startsWith('Kredensial Cloudeka') ? error.message : 'Portfolio atau penyimpanan sedang tidak tersedia.' });
    if (!res.destroyed) res.destroy();
  }
}

