import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import styles from './landing.module.css';
import PricingEditor from '../../components/PricingEditor';
import PortfolioEditor from '../../components/PortfolioEditor';
import AdminProfile from '../../components/AdminProfile';
import AdminIcon from '../../components/AdminIcon';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { ArrowUpRight, ChevronRight, Eye, FileText, Search, SlidersHorizontal } from 'lucide-react';

const endpoint = '/api/landing-admin';
export default function LandingAdmin() {
  const [draft, setDraft] = useState(null);
  const [published, setPublished] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [language, setLanguage] = useState('Id');
  const [active, setActive] = useState('');
  const [search, setSearch] = useState('');
  const [pricingView, setPricingView] = useState('wording');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [overview, setOverview] = useState(true);
  const sidebarToggle = useRef(null);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const update = () => setSidebarOpen(!mobile.matches);
    update();
    mobile.addEventListener('change', update);
    return () => mobile.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!sidebarOpen || !draft) return;
    function closeOnEscape(event) {
      if (event.key !== 'Escape' || !window.matchMedia('(max-width: 760px)').matches) return;
      setSidebarOpen(false);
      sidebarToggle.current?.focus();
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen, Boolean(draft)]);
  const [showVideo, setShowVideo] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setShowVideo(!preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const edits = draft ? Object.fromEntries(draft.entries.flatMap((entry, index) => {
    const original = published.entries[index];
    return entry.id !== original.id || entry.en !== original.en
      ? [[entry.key, { id: entry.id, en: entry.en }]] : [];
  })) : {};
  const count = Object.keys(edits).length;
  const entry = draft?.entries.find((item) => item.key === active);
  const visible = draft?.entries.filter((item) =>
    (item.id + ' ' + item.en).toLowerCase().includes(search.trim().toLowerCase())) ?? [];

  function loadPage(value) {
    setDraft(value);
    setPublished(value);
    setActive(value?.entries[0]?.key ?? '');
    setSearch('');
    setPricingView('wording');
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async (response) => {
      if (response.status === 401) return;
      if (!response.ok) throw new Error('Sesi admin gagal dimuat.');
      const hero = await response.json();
      loadPage(hero);
    }).catch((error) => {
      if (!controller.signal.aborted) setNotice(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function submit(method, body, page = draft?.page ?? 'home') {
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(endpoint + '?page=' + encodeURIComponent(page), {
        method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const value = response.status === 204 ? null : await response.json();
      if (!response.ok) {
        if (response.status === 401 && method !== 'POST') {
          loadPage(null);
        }
        throw new Error(value?.error ?? 'Permintaan gagal.');
      }
      if (method === 'PUT') {
        setDraft(value);
        setPublished(value);
      } else loadPage(value);
      if (method === 'GET') setOverview(false);
      if (method === 'POST' || method === 'DELETE') setOverview(true);
      if (method === 'PUT') setNotice('Perubahan sudah dipublikasikan ke landing page.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function navigate(page) {
    if (busy || (!overview && page === draft.page)) return;
    if (count && !window.confirm('Pindah halaman dan buang perubahan yang belum dipublikasikan?')) return;
    if (page === 'overview') {
      setDraft(published);
      setOverview(true);
    } else void submit('GET', undefined, page);
    if (window.matchMedia('(max-width: 760px)').matches) {
      setSidebarOpen(false);
      sidebarToggle.current?.focus();
    }
  }

  return (
    <main className={styles.admin + ' ' + (draft ? styles.signedIn : styles.signIn)}>
      <Head><title>Admin Landing Page · Skydio</title><meta name="robots" content="noindex" /><link rel="icon" href="/assets/skydio-icon.png" type="image/png" /></Head>
      {draft && <header className={styles.top}>
        <div className={styles.brand}>
          {draft && <button ref={sidebarToggle} type="button" className={styles.menuToggle}
            aria-label={sidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
            aria-expanded={sidebarOpen} aria-controls="landing-sidebar"
            onClick={() => setSidebarOpen((open) => !open)}>
            <span aria-hidden="true" />
          </button>}
          <img src="/assets/skydio-logo.png" alt="Skydio" />
        </div>
        <div className={styles.actions}>
          <a href={'https://skydio.id' + (overview ? '/' : draft.pages[draft.page].href)} target="_blank" rel="noreferrer">Buka halaman ↗</a>
          {draft?.profile && <AdminProfile key={draft.profile.id} profile={draft.profile} busy={busy} logout={() => {
            if (!count || window.confirm('Keluar dan buang perubahan yang belum dipublikasikan?')) submit('DELETE');
          }} />}
        </div>
      </header>}
      {draft && notice && <p className={styles.notice} role="status">{notice}</p>}
      {!draft ? (
        <div className={styles.signInStage}>
          {showVideo && <video className={styles.signInVideo} autoPlay muted loop playsInline aria-hidden="true"
            poster="/assets/og-image.png" src="/assets/SKYDIO-Showreel-2026.mp4" />}
          <div className={styles.signInCenter}>
            {loading ? <p className={styles.signInLoading} role="status">Memeriksa sesi…</p> : (
        <form className={styles.panel + ' ' + styles.login} onSubmit={(event) => {
          event.preventDefault();
          submit('POST', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <h2>Masuk sebagai admin</h2>
          {notice && <p className={styles.notice} role="status">{notice}</p>}
          <label>Username<input name="username" autoComplete="username" required maxLength={128} /></label>
          <label>Kata sandi<input name="password" type="password" autoComplete="current-password" required /></label>
          <button type="submit" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
        </form>
            )}
          </div>
          {showVideo && <button type="button" className={styles.pauseShowreel} onClick={() => setShowVideo(false)}>Jeda latar</button>}
        </div>
      ) : (
        <div className={styles.workspace + (sidebarOpen ? '' : ' ' + styles.sidebarCollapsed)}>
          {sidebarOpen && <button type="button" className={styles.sidebarBackdrop} aria-label="Tutup sidebar"
            onClick={() => { setSidebarOpen(false); sidebarToggle.current?.focus(); }} />}
          <nav id="landing-sidebar" className={styles.pages} aria-label="Halaman publik" hidden={!sidebarOpen}>
            <button type="button" aria-current={overview ? 'page' : undefined} disabled={busy}
              onClick={() => navigate('overview')}><AdminIcon name="overview" />Ringkasan</button>
            <h2>Halaman publik</h2>
            {Object.entries(draft.pages).map(([key, page]) => (
              <button key={key} type="button" aria-current={!overview && draft.page === key ? 'page' : undefined}
                disabled={busy} onClick={() => navigate(key)}><AdminIcon name={key} />{page.title}</button>
            ))}
          </nav>
          <section className={styles.content} aria-labelledby="page-heading" aria-busy={busy}>
          <header className={styles.pageHeading}>
            <div>
              <h2 id="page-heading">{overview ? 'Ringkasan Admin' : draft.pages[draft.page].title}</h2>
              {overview && <p className={styles.count}>Kelola konten, karya, dan harga layanan Skydio.</p>}
              {!overview && draft.page !== 'portfolio' && <p role="status" className={count ? styles.pending : styles.count}>
                {count ? count + ' blok belum dipublikasikan' : 'Semua perubahan tersimpan'}
              </p>}
            </div>
          </header>
          {overview ? <div className={styles.overviewGrid}>
            <section className={styles.panel}>
              <h3>Halaman publik</h3>
              <table className={styles.lightTable} aria-label="Editor halaman publik">
                <thead><tr><th scope="col">Halaman</th><th scope="col">Aksi</th></tr></thead>
                <tbody>{Object.entries(draft.pages).map(([key, page]) => <tr key={key}>
                  <th scope="row">{page.title}</th>
                  <td><button type="button" disabled={busy} onClick={() => navigate(key)}>Kelola</button></td>
                </tr>)}</tbody>
              </table>
            </section>
            <section className={styles.panel + ' ' + styles.quickPanel}>
              <h3>Akses cepat</h3>
              <button type="button" disabled={busy} onClick={() => navigate('portfolio')}><AdminIcon name="portfolio" />Kelola karya Portfolio</button>
              <button type="button" disabled={busy} onClick={() => navigate('pricing')}><AdminIcon name="pricing" />Kelola halaman Harga</button>
            </section>
          </div> : draft.page === 'portfolio' ? <PortfolioEditor /> : <>
          <Tabs value={draft.page === 'pricing' ? pricingView : 'wording'} onValueChange={setPricingView}>
          {draft.page === 'pricing' && <>
            <TabsList className={styles.pricingTabs} aria-label="Bagian halaman Harga">
              <TabsTrigger value="wording"><FileText aria-hidden="true" /> Detail teks</TabsTrigger>
              <TabsTrigger value="settings"><SlidersHorizontal aria-hidden="true" /> Pengaturan harga</TabsTrigger>
            </TabsList>
            <TabsContent value="settings" forceMount hidden={pricingView !== 'settings'}>
              <PricingEditor />
            </TabsContent>
          </>}
          <TabsContent value="wording" forceMount hidden={draft.page === 'pricing' && pricingView !== 'wording'}>
          <div className={styles.grid + ' ' + styles.contentEditor}>
          <aside className={styles.panel} aria-label="Daftar konten">
            <div className={styles.editorHeading}><h3>Blok konten</h3><span aria-label={visible.length + ' blok konten'}>{visible.length}</span></div>
            <div className={styles.searchField}>
              <Search aria-hidden="true" />
              <Input aria-label="Cari konten" placeholder="Cari konten…" type="search" value={search}
                onChange={(event) => setSearch(event.target.value)} />
            </div>
            {!visible.length && <p className={styles.count}>{search.trim() ? 'Tidak ada hasil pencarian.' : 'Halaman ini belum punya blok yang bisa diedit.'}</p>}
            {!!visible.length && <div className={styles.tableFrame + ' ' + styles.contentTable} tabIndex={0} role="region" aria-label="Tabel blok konten">
              <table className={styles.lightTable}>
                <thead><tr><th scope="col">Konten</th></tr></thead>
                <tbody>{visible.map((item) => (
                  <tr key={item.key} data-selected={item.key === active || undefined}>
                    <td><Button className={styles.blockChoice} variant="ghost" type="button"
                      aria-pressed={item.key === active} onClick={() => setActive(item.key)}>
                      <FileText aria-hidden="true" /><span className={styles.blockExcerpt}>{item.id}</span><ChevronRight aria-hidden="true" />
                    </Button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
          </aside>
          <div className={styles.editColumn}>
          <form className={styles.panel} onSubmit={(event) => { event.preventDefault(); submit('PUT', edits); }}>
            <h3>Edit teks</h3>
            <div className={styles.languageFields}>
            {entry && (entry.bilingual ? [['id', 'Indonesia'], ['en', 'Inggris']] : [['id', 'Teks']]).map(([key, label]) => (
              <label key={entry.key + key}>{label}<Textarea required maxLength={2000} disabled={busy} value={entry[key]}
                onChange={(event) => {
                  const value = event.target.value;
                  setDraft({ ...draft, entries: draft.entries.map((item) =>
                    item.key === entry.key ? { ...item, [key]: value } : item) });
                }} /></label>
            ))}
            </div>
          {entry && <section className={styles.preview} aria-labelledby="preview-heading">
            <div className={styles.top}>
              <h3 id="preview-heading"><Eye aria-hidden="true" /> Pratinjau teks</h3>
              {entry?.bilingual && <select aria-label="Bahasa pratinjau" value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="Id">Indonesia</option><option value="En">Inggris</option>
              </select>}
            </div>
            <p>{entry?.[entry.bilingual && language === 'En' ? 'en' : 'id']}</p>
          </section>}
            <div className={styles.actions}>
              <Button variant="ghost" type="button" disabled={busy || !count} onClick={() => setDraft(published)}>Batalkan perubahan</Button>
              <Button type="submit" disabled={busy || !count}>{busy ? 'Memproses…' : count ? 'Publikasikan (' + count + ')' : 'Publikasikan'}<ArrowUpRight aria-hidden="true" /></Button>
            </div>
          </form>
          </div>
          </div>
          </TabsContent>
          </Tabs>
          </>}
          </section>
        </div>
      )}
    </main>
  );
}
