'use client';

import PmLogin from './pm-login';
import { useRouter } from 'next/navigation';
import { pmPath, readPmRoute } from '../../lib/pm-routes';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {useEffect, useState} from 'react';
import ErpWorkspace from '../../components/ErpWorkspace';
import {useAuth} from './auth-provider';
import styles from './session.module.css';

export default function ConnectedWorkspace({route}) {
  const router = useRouter();
  useEffect(()=>{
    if (route || !location.hash) return;
    const legacy = readPmRoute([location.hash.slice(1).toLowerCase()]);
    if (legacy) router.replace(pmPath(legacy.key));
  },[route,router]);
  const {
    client,
    user,
    setUser,
    busy,
    setBusy,
    initializing,
    message,
    setMessage,
    login: authLogin,
    logout: authLogout
  } = useAuth();

  const [profile, setProfile] = useState(false);

  async function login(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await authLogin(
      data.get('username'),
      data.get('password')
    );
  }

  async function logout() {
    setProfile(false);
    await authLogout();
  }

  if (initializing) {
    return (
      <main className={styles.login}>
        <div className={styles.loginCard}
             role="status"
             aria-live="polite">
          <img src="/assets/skydio-logo.png"
               alt="Skydio"
               style={{width:160,margin:'0 auto'}} />
          <p>Memeriksa sesi...</p>
        </div>
      </main>
    );
  }

  if(!user)return <PmLogin onSubmit={login} busy={busy} message={message}/>;
  return <><ErpWorkspace key={route ? pmPath(route.key,route.subpage) : 'entry'} route={route} goTo={(key,subpage,replace=false)=>router[replace?'replace':'push'](pmPath(key,subpage))} account={{avatar:user.user_metadata?.pm_avatar,token:client.token,team:client.team,upload:client.upload,media:client.media,logout,profile:()=>{setMessage('');setProfile(true)}}}/>
    {profile&&<div className={styles.overlay}><form className={styles.form} role="dialog" aria-modal="true" aria-label="Profil" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget,data=new FormData(form);
      if(data.get('password')!==data.get('confirm')){setMessage('Kata sandi belum cocok.');return}
      setBusy(true);try{await client.changePassword(data.get('password'));form.reset();setMessage('Kata sandi berhasil diubah.')}catch(err){setMessage(err.message)}finally{setBusy(false)}
    }}><h2>Profil akun</h2><p>{user.email}</p><label>Ganti avatar<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{
      const file=e.target.files?.[0];if(!file)return;
      setBusy(true);try{setUser(await client.updateAvatar(file));setMessage('Avatar tersimpan.')}catch(err){setMessage(err.message)}finally{setBusy(false)}
    }}/></label><label>Kata sandi baru<Input autoFocus required minLength={8} type="password" name="password" autoComplete="new-password"/></label>
      <label>Ulangi kata sandi<Input required type="password" name="confirm" autoComplete="new-password"/></label>
      <Button type="submit" disabled={busy}>Simpan kata sandi</Button><button type="button" onClick={()=>setProfile(false)}>Tutup</button><p role="status">{message}</p>
    </form></div>}</>;
}







