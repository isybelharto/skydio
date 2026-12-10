import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { studioRoot } from './landing-content';

export const projectUrl = 'https://evlhqairoqlqfzimupgy.supabase.co';

export async function publicKey() {
  if (process.env.SKYDIO_SUPABASE_PUBLISHABLE_KEY) return process.env.SKYDIO_SUPABASE_PUBLISHABLE_KEY;
  const config = await readFile(path.join(studioRoot, 'cloud-config.js'), 'utf8');
  const key = config.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0];
  if (!key) throw new Error('Publishable key Supabase Skydio belum tersedia.');
  return key;
}
