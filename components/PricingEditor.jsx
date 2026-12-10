import { useEffect, useState } from 'react';
import { Check, Clapperboard, Tag } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import styles from '../pages/admin/landing.module.css';

const endpoint = '/api/landing-admin?page=pricing&section=catalog';
const formatPrice = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const groupDigits = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const units = { min: 'Menit', sec: 'Detik', '/image': 'Gambar', '/second': 'Per detik', '/minute': 'Per menit',
  '/avatar': 'Avatar', '/scene': 'Scene', '/project': 'Proyek', '/script': 'Naskah', '/language': 'Bahasa' };

export default function PricingEditor() {
  const [catalog, setCatalog] = useState([]);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const categories = Array.from(new Set(catalog.map(({ category }) => category)));
  const saved = catalog.find(({ name }) => name === draft?.name);
  const changed = saved && ['price', 'duration', 'difficulty', 'unit'].some((key) => String(saved[key]) !== String(draft[key]));

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCatalog(data);
      setDraft(data[0] ?? null);
    }).catch((error) => {
      if (!controller.signal.aborted) setNotice(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, []);

  function select(service) {
    if (changed && !window.confirm('Ganti layanan dan buang perubahan harga yang belum dipublikasikan?')) return;
    setDraft(service);
    setNotice('');
  }

  async function publish(event) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, price: Number(draft.price), duration: Number(draft.duration), difficulty: Number(draft.difficulty) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCatalog(data);
      setDraft(data.find(({ name }) => name === draft.name));
      setNotice('Harga layanan sudah dipublikasikan ke halaman Harga lokal.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.pricingCatalog} aria-labelledby="pricing-catalog-heading">
      <header className={styles.catalogHeader}>
        <span className={styles.catalogIcon}><Tag aria-hidden="true" /></span>
        <div><h3 id="pricing-catalog-heading">Katalog harga layanan</h3>
          <p className={styles.count}>{catalog.length ? catalog.length + ' layanan · ' + categories.length + ' kategori' : 'Harga dasar dan durasi minimum'}</p></div>
      </header>
      {notice && <p className={styles.catalogNotice} role="status">{notice}</p>}
      {!draft ? (busy && <p className={styles.catalogNotice} role="status">Memuat katalog…</p>) : (
        <form className={styles.catalogForm} onSubmit={publish}>
          <section className={styles.catalogService} aria-labelledby="catalog-service-heading">
          <h4 id="catalog-service-heading"><Clapperboard aria-hidden="true" /> Pilih layanan</h4>
          <label>Kategori<select disabled={busy} value={draft.category}
            onChange={(event) => select(catalog.find(({ category }) => category === event.target.value))}>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select></label>
          <label>Layanan<select disabled={busy} value={draft.name}
            onChange={(event) => select(catalog.find(({ name }) => name === event.target.value))}>
            {catalog.filter(({ category }) => category === draft.category).map(({ name }) => <option key={name}>{name}</option>)}
          </select></label>
          </section>
          <section className={styles.catalogTerms} aria-label="Harga dan parameter layanan">
          <label className={styles.catalogPrice}>Harga dasar
            <span className={styles.priceControl}><span aria-hidden="true">Rp</span>
            <Input aria-label="Harga dasar (rupiah)" required disabled={busy} type="text" inputMode="numeric"
            value={groupDigits(draft.price)} onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
              event.target.setCustomValidity(Number(digits) > 1e12 ? 'Harga maksimal Rp1.000.000.000.000.' : '');
              setDraft({ ...draft, price: digits });
            }} /></span></label>
          <div className={styles.catalogParameters}>
          {[['duration', 'Durasi atau jumlah minimum', 1, 1e6],
            ['difficulty', 'Tingkat kesulitan (1–10)', 1, 10]].map(([key, label, min, max]) => (
              <label key={key}>{label}<Input required disabled={busy} type="number" min={min} max={max} step="1"
                value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>
            ))}
          <label>Satuan<select disabled={busy} value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })}>
            {(saved.unit.startsWith('/') ? [saved.unit] : ['min', 'sec']).map((unit) => <option key={unit} value={unit}>{units[unit] ?? unit}</option>)}
          </select></label>
          </div>
          </section>
          <footer className={styles.catalogFooter}>
            <p>Harga terbit <strong>{formatPrice.format(Number(saved.price) || 0)}</strong></p>
            <div className={styles.actions}>
              <Button variant="ghost" type="button" disabled={busy || !changed} onClick={() => setDraft(saved)}>Batalkan perubahan</Button>
              <Button type="submit" disabled={busy || !changed}><Check aria-hidden="true" />{busy ? 'Memproses…' : 'Publikasikan harga'}</Button>
            </div>
          </footer>
        </form>
      )}
    </section>
  );
}
