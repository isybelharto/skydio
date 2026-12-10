import {Table} from './ui/table';
import { useEffect, useState } from 'react';
import styles from '../pages/admin/landing.module.css';

const endpoint = '/api/portfolio';
const empty = { title: '', category: '', description: '', sort_order: 0, published: false, featured: false };
const files = [
  ['thumbnail', 'Thumbnail', 'image/jpeg,image/png,image/webp'],
  ['video', 'Video', 'video/mp4,video/webm'],
];

async function request(url, options) {
  const response = await fetch(url, options);
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'Permintaan Portfolio gagal.');
  return data;
}

export default function PortfolioEditor() {
  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState('existing');
  const [search, setSearch] = useState('');
  const [publication, setPublication] = useState('');
  const visibleRows = rows.filter((item) =>
    (!publication || (publication === 'published') === item.published) &&
    (item.title + ' ' + item.category).toLocaleLowerCase('id').includes(search.trim().toLocaleLowerCase('id')));
  const [fileChanged, setFileChanged] = useState(false);
  const baseline = rows.find((item) => item.id === draft.id) ?? empty;
  const dirty = fileChanged || JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    const controller = new AbortController();
    request(endpoint, { signal: controller.signal }).then((items) => {
      setRows(items);
      setDraft(items[0] ?? empty);
      setReady(true);
    }).catch((error) => {
      if (!controller.signal.aborted) setNotice(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, []);

  function select(item) {
    setDraft(item);
    setVersion((value) => value + 1);
    setNotice('');
    setFileChanged(false);
  }

  function choose(nextTab, item) {
    if (dirty && !window.confirm('Buang perubahan karya yang belum disimpan?')) return;
    setTab(nextTab);
    select(item);
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    let next = { ...draft, sort_order: Number(draft.sort_order) };
    setBusy(true);
    try {
      for (const [key, label] of files) {
        const file = values.get(key);
        if (!file?.size) continue;
        setNotice('Mengunggah ' + label.toLowerCase() + '…');
        const uploaded = await request(endpoint + '?upload=1', {
          method: 'POST', headers: { 'Content-Type': file.type }, body: file,
        });
        next = { ...next, [key]: uploaded.key };
        setDraft(next);
        form.elements.namedItem(key).value = '';
      }
      const url = endpoint + (next.id ? '?id=' + next.id : '');
      const saved = await request(url, { method: next.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      setRows((items) => [...items.filter((item) => item.id !== saved.id), saved]
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)));
      select(saved);
      setTab('existing');
      setNotice(saved.published ? 'Karya sudah terbit.' : 'Draf karya tersimpan.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm('Hapus karya ini dari Portfolio dan Beranda?')) return;
    setBusy(true);
    try {
      await request(endpoint + '?id=' + draft.id, { method: 'DELETE' });
      setRows((items) => items.filter((item) => item.id !== draft.id));
      select(rows.find((item) => item.id !== draft.id) ?? empty);
      setNotice('Karya sudah dihapus dari situs.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  return <section className={styles.panel} aria-labelledby="portfolio-heading">
    <h3 id="portfolio-heading">Karya Portfolio</h3>
    {busy && !ready && <p role="status">Memuat karya…</p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {ready && <>
      <div className={styles.pricingTabs} role="group" aria-label="Bagian Portfolio">
        <button type="button" aria-pressed={tab === 'existing'} disabled={busy}
          onClick={() => tab !== 'existing' && choose('existing', rows[0] ?? empty)}>Karya existing ({rows.length})</button>
        <button type="button" aria-pressed={tab === 'new'} disabled={busy}
          onClick={() => tab !== 'new' && choose('new', empty)}>Tambah baru</button>
      </div>
      <div className={tab === 'existing' ? styles.portfolioLayout : undefined}>
      {tab === 'existing' && <aside className={styles.panel} aria-label="Daftar karya">
        {!!rows.length && <div className={styles.actions}>
          <label>Cari karya<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Status<select value={publication} onChange={(event) => setPublication(event.target.value)}>
            <option value="">Semua status</option><option value="published">Terbit</option><option value="draft">Draf</option>
          </select></label>
        </div>}
        {!rows.length && <p className={styles.count}>Belum ada karya yang dikelola dari admin.</p>}
        {!!rows.length && !visibleRows.length && <p className={styles.count}>Tidak ada karya yang cocok dengan filter.</p>}
        {!!visibleRows.length && <div className={styles.tableFrame} tabIndex={0} role="region" aria-label="Tabel karya Portfolio">
          <Table className={styles.lightTable}>
            <thead><tr><th scope="col">Karya</th><th scope="col">Status</th><th scope="col">Beranda</th><th scope="col">Aksi</th></tr></thead>
            <tbody>{visibleRows.map((item) => (
              <tr key={item.id} data-selected={draft.id === item.id || undefined}>
                <th scope="row">{item.title}<small>{item.category}</small></th>
                <td><span className={item.published ? styles.statusLive : styles.statusDraft}>{item.published ? 'Terbit' : 'Draf'}</span></td>
                <td>{item.featured ? (item.published ? 'Tampil' : 'Saat terbit') : '—'}</td>
                <td><button type="button" disabled={busy} aria-label={'Edit ' + item.title}
                  aria-pressed={draft.id === item.id} onClick={() => item.id !== draft.id && choose('existing', item)}>Edit</button></td>
              </tr>
            ))}</tbody>
          </Table>
        </div>}
      </aside>}
      {(tab === 'new' || draft.id) && <form key={version} className={styles.panel} onSubmit={save}>
        <h3>{draft.id ? 'Edit karya' : 'Tambah karya'}</h3>
        {[['title', 'Judul', 120], ['category', 'Kategori', 80], ['description', 'Deskripsi', 1000]].map(([key, label, limit]) => {
          const Control = key === 'description' ? 'textarea' : 'input';
          return <label key={key}>{label}<Control required={key !== 'description'} maxLength={limit}
            disabled={busy} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>;
        })}
        {files.map(([key, label, accept]) => <label key={key}>{label}
          <input name={key} type="file" required={!draft[key]} accept={accept} disabled={busy}
            onChange={() => setFileChanged(true)} />
          {draft[key] && <span className={styles.count}>File saat ini tetap dipakai jika tidak diganti.</span>}
        </label>)}
        <label>Urutan<input required type="number" min="0" max="9999" value={draft.sort_order}
          disabled={busy} onChange={(event) => setDraft({ ...draft, sort_order: event.target.value })} /></label>
        <label>Status<select value={draft.published ? 'published' : 'draft'} disabled={busy}
          onChange={(event) => setDraft({ ...draft, published: event.target.value === 'published' })}>
          <option value="draft">Draf</option><option value="published">Terbit</option>
        </select></label>
        <label>Tampil di Beranda<select value={draft.featured ? 'yes' : 'no'} disabled={busy}
          onChange={(event) => setDraft({ ...draft, featured: event.target.value === 'yes' })}>
          <option value="no">Tidak</option><option value="yes">Ya, setelah terbit</option>
        </select></label>
        <div className={styles.actions}>
          <button type="submit" disabled={busy}>Simpan karya</button>
          {draft.id && <button type="button" disabled={busy} onClick={remove}>Hapus karya</button>}
        </div>
      </form>}
      </div>
    </>}
  </section>;
}
