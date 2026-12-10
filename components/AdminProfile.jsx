import { useEffect, useRef, useState } from 'react';
import styles from '../pages/admin/landing.module.css';
import AdminIcon from './AdminIcon';

export default function AdminProfile({ profile, busy, logout }) {
  const [avatar, setAvatar] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const menu = useRef(null);
  const key = 'skydio-adm-avatar-' + profile.id;

  useEffect(() => {
    try { setAvatar(localStorage.getItem(key) ?? ''); }
    catch { setAvatar(''); }
  }, [key]);

  async function update(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 ** 2) {
      setStatus('Pilih PNG, JPG, atau WebP maksimal 5 MB.');
      return;
    }
    setSaving(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const side = Math.min(bitmap.width, bitmap.height);
      canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128);
      bitmap.close();
      const image = canvas.toDataURL('image/webp', .85);
      localStorage.setItem(key, image);
      setAvatar(image);
      setStatus('Avatar tersimpan di browser ini.');
    } catch { setStatus('Avatar gagal disimpan.'); }
    finally { setSaving(false); }
  }

  return <details ref={menu} className={styles.profile} onKeyDown={(event) => {
    if (event.key === 'Escape' && menu.current.open) {
      menu.current.open = false;
      menu.current.querySelector('summary').focus();
    }
  }}>
    <summary aria-label={'Profil ' + profile.username}>
      <span className={styles.profileAvatar} aria-hidden="true">
        {avatar ? <img src={avatar} alt="" /> : profile.username.slice(0, 2).toUpperCase()}
      </span>
      <span className={styles.profileName}>{profile.username}</span>
    </summary>
    <div className={styles.profilePanel}>
      <label className={styles.avatarPicker}>
        <AdminIcon name="avatar" />
        <span>{saving ? 'Menyimpan…' : 'Ganti avatar'}</span>
        <input id="admin-avatar-file" aria-label="Ganti avatar" type="file" accept="image/png,image/jpeg,image/webp" disabled={saving} onChange={update} />
      </label>
      {status && <p role="status">{status}</p>}
      <button type="button" disabled={busy || saving} onClick={logout}><AdminIcon name="logout" />Keluar</button>
    </div>
  </details>;
}
