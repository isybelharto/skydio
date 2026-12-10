import {adminOriginAllowed} from '../../lib/admin-origin';
import { projectUrl as supabase, publicKey } from '../../lib/pm-config';


import { editPage, pages, publishPage } from '../../lib/landing-pages.js';
import { readPricing, savePricing } from '../../lib/pricing-catalog.js';


const adminEmails = new Set(
  (process.env.SKYDIO_LANDING_ADMIN_EMAILS ?? process.env.SKYDIO_LANDING_ADMIN_EMAIL ?? 'bell@skydio.id')
    .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
);
export const sessionCookie = 'landing_admin_session';

function cookie(value, age) {
  const secure = process.env.SKYDIO_ADMIN_ORIGIN?.startsWith('https:') ? '; Secure' : '';
  return `${sessionCookie}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
}

async function auth(endpoint, options = {}) {
  return supabaseRequest('/auth/v1/' + endpoint, options);
}

export async function supabaseRequest(endpoint, options = {}) {
  const key = await publicKey();
  return fetch(supabase + endpoint, {
    ...options, headers: { apikey: key, ...options.headers }, signal: AbortSignal.timeout(8000),
  });
}

export async function portfolioAdminToken(req) {
  const token = req.cookies[sessionCookie];
  if (!token) return null;
  const result = await auth('user', { headers: { Authorization: 'Bearer ' + token } });
  return result.ok && adminEmails.has((await result.json()).email?.toLowerCase()) ? token : null;
}

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } };

export default async function landingAdmin(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && !adminOriginAllowed(req)) {
    return res.status(403).json({ error: 'Origin tidak diizinkan.' });
  }
  const page = req.query.page ?? 'home';
  if (typeof page !== 'string' || !Object.hasOwn(pages, page)) return res.status(404).json({ error: 'Halaman tidak ditemukan.' });
  const resultFor = (entries, user) => ({ page, entries, pages, profile: { id: user.id, username: user.email.split('@')[0] } });
  try {
    if (req.method === 'POST' && req.query.session === 'pm') {
      const authorization=req.headers.authorization||'';
      if(!/^Bearer [\w.-]+$/.test(authorization))return res.status(401).end();
      const result=await auth('user',{headers:{Authorization:authorization}});
      if(!result.ok)return res.status(401).end();
      const user=await result.json();
      if(user.email?.toLowerCase()!=='bell@skydio.id'||!adminEmails.has(user.email.toLowerCase()))return res.status(403).end();
      res.setHeader('Set-Cookie',cookie(authorization.slice(7),3600));
      return res.status(204).end();
    }
    if (req.method === 'POST') {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
      const email = username.includes('@') ? username : username + '@skydio.id';
      const password = req.body?.password;
      if (!adminEmails.has(email) || typeof password !== 'string' || !password) {
        return res.status(401).json({ error: 'Kredensial admin tidak valid.' });
      }
      const result = await auth('token?grant_type=password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
      });
      if (result.status === 429) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
      if (result.status >= 500) throw new Error('Supabase Auth unavailable');
      if (!result.ok) return res.status(401).json({ error: 'Kredensial admin tidak valid.' });
      const session = await result.json();
      if (!adminEmails.has(session.user?.email?.toLowerCase()) || !session.access_token) {
        return res.status(403).json({ error: 'Akun ini tidak memiliki akses admin.' });
      }
      res.setHeader('Set-Cookie', cookie(session.access_token, Math.min(session.expires_in, 3600)));
      return res.status(200).json(resultFor(await editPage(page), session.user));
    }
    if (req.method === 'DELETE') {
      res.setHeader('Set-Cookie', [cookie('', 0), cookie('', 0).replace('Path=/api;', 'Path=/api/landing-admin;')]);
      return res.status(204).end();
    }
    if (!['GET', 'PUT'].includes(req.method)) {
      res.setHeader('Allow', 'GET, POST, PUT, DELETE');
      return res.status(405).end();
    }
    const token = req.cookies[sessionCookie];
    if (!token) return res.status(401).json({ error: 'Masuk sebagai admin.' });
    const result = await auth('user', { headers: { Authorization: 'Bearer ' + token } });
    if (result.status >= 500) throw new Error('Supabase Auth unavailable');
    const user = result.ok ? await result.json() : null;
    if (!adminEmails.has(user?.email?.toLowerCase())) {
      return res.status(401).json({ error: 'Sesi berakhir. Masuk kembali.' });
    }
    if (page === 'pricing' && req.query.section === 'catalog') {
      if (req.method === 'GET') return res.status(200).json(await readPricing());
      const catalog = await savePricing(req.body);
      return catalog ? res.status(200).json(catalog)
        : res.status(400).json({ error: 'Periksa harga, durasi, satuan, dan tingkat kesulitan.' });
    }
    if (req.method === 'GET') return res.status(200).json(resultFor(await editPage(page), user));
    const entries = await publishPage(page, req.body);
    if (!entries) return res.status(400).json({ error: 'Periksa isi dan panjang teks yang diubah.' });
    return res.status(200).json(resultFor(entries, user));
  } catch {
    return res.status(500).json({ error: 'Admin landing page tidak dapat memproses permintaan.' });
  }
}


