import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import styles from './session.module.css';

export default function PmLogin({ onSubmit, busy, message, label = "Login Skydio PM", theme = "pm" }) {
  const [visible, setVisible] = useState(false);
  const erp = theme === "erp";
  return <main className={erp ? `erp-v2 ${styles.login} ${styles.erpLogin}` : styles.login}>
    <form className={styles.loginCard} onSubmit={onSubmit} aria-label={label}>
      <header>
        <img src={erp ? "/brand/skydio-logo.png" : "/assets/skydio-logo.png"} alt="Skydio"/>
      </header>
      <div className={styles.loginField}>
        <label htmlFor="pm-username">Username</label>
        <Input id="pm-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Masukkan username" required/>
      </div>
      <div className={styles.loginField}>
        <label htmlFor="pm-password">Kata sandi</label>
        <div className={styles.password}>
          <LockKeyhole size={15} aria-hidden="true"/>
          <Input id="pm-password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan kata sandi" required/>
          <button type="button" aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={()=>setVisible(value=>!value)}>
            {visible ? <EyeOff size={16} aria-hidden="true"/> : <Eye size={16} aria-hidden="true"/>}
          </button>
        </div>
      </div>
      {message && <p className={styles.loginMessage} role="status">{message}</p>}
      <Button className={styles.loginSubmit} type="submit" disabled={busy}>{busy ? 'Memeriksa sesi…' : 'Masuk'}</Button>
    </form>
  </main>;
}
