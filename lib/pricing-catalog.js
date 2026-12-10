import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { landingRoot } from './landing-content.js';

const contentDir = process.env.SKYDIO_CONTENT_DIR ?? path.resolve(process.cwd(), '.content');
const catalogFile = path.join(contentDir, 'pricing-catalog.json');
const assignment = /(window\.skydioPricingServices\s*=\s*)(\{[\s\S]*?\})(;\s*const tabs)/;

async function source() {
  const script = await readFile(path.join(landingRoot, 'js', 'pricing-catalog.js'), 'utf8');
  const match = script.match(assignment);
  if (!match) throw new Error('Katalog harga tidak ditemukan.');
  return { script, catalog: JSON.parse(match[2]) };
}

async function overrides() {
  try { return JSON.parse(await readFile(catalogFile, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return {}; }
}

function merge(catalog, prices) {
  return Object.fromEntries(Object.entries(catalog).map(([category, services]) => [
    category, services.map(([name, difficulty, price, duration, unit]) => {
      const record = prices[name];
      return record ? [name, '⭐'.repeat(record.difficulty), formatPrice(record.price), String(record.duration), record.unit]
        : [name, difficulty, price, duration, unit];
    }),
  ]));
}

function formatPrice(price) {
  return 'Rp' + new Intl.NumberFormat('id-ID').format(price);
}

function records(catalog) {
  return Object.entries(catalog).flatMap(([category, services]) => services.map(([name, difficulty, price, duration, unit]) => ({
    category, name, difficulty: [...difficulty].filter((star) => star === '⭐').length,
    price: Number(price.replace(/\D/g, '')), duration: Number(duration), unit,
  })));
}

export async function readPricing() {
  const [{ catalog }, prices] = await Promise.all([source(), overrides()]);
  return records(merge(catalog, prices));
}

let pending = Promise.resolve();

export function savePricing(input) {
  const operation = pending.then(() => writePricing(input));
  pending = operation.catch(() => {});
  return operation;
}

async function writePricing(input) {
  const [{ catalog }, prices] = await Promise.all([source(), overrides()]);
  const service = records(catalog).find(({ name }) => name === input?.name);
  const validNumber = (value, minimum, maximum) => Number.isSafeInteger(value) && value >= minimum && value <= maximum;
  if (!service || !validNumber(input.price, 0, 1e12) || !validNumber(input.duration, 1, 1e6) ||
      !validNumber(input.difficulty, 1, 10) || !['min', 'sec', service.unit].includes(input.unit)) return null;
  const { name, price, duration, difficulty, unit } = input;
  prices[name] = { price, duration, difficulty, unit };
  await mkdir(contentDir, { recursive: true });
  const temporary = path.join(contentDir, randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(prices, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, catalogFile);
  } finally { await rm(temporary, { force: true }); }
  return records(merge(catalog, prices));
}

export async function renderPricingScript() {
  const [{ script, catalog }, prices] = await Promise.all([source(), overrides()]);
  return script.replace(assignment, (_match, prefix, _catalog, suffix) =>
    prefix + JSON.stringify(merge(catalog, prices)) + suffix);
}
