import Link from 'next/link';
import { pmPath } from '../lib/pm-routes';
import { useState } from 'react';
import { LayoutDashboard, Clapperboard, Wallet, UsersRound, Megaphone, Handshake, Cpu, Globe, ShieldCheck, Menu, PanelLeft, Search, ChevronDown, UserRound, LogOut, RefreshCw } from 'lucide-react';
import { Button } from './ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu';
import { modules } from '../lib/erp-model';
import styles from '../pages/erp.module.css';

const icons = { operations: LayoutDashboard, project: Clapperboard, finance: Wallet, hr: UsersRound, marketing: Megaphone, sales: Handshake, technology: Cpu, website: Globe };
export default function PmNavigation({ allowed, active, navigate, settings, openSettings, inSettings, account, user, loaded, refresh }) {
  const [expanded, setExpanded] = useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const [query,setQuery]=useState('');
  const title=key=>key==='operations'?'Dashboard':modules[key].label;
  const matches=query.trim()?allowed.filter(key=>title(key).toLowerCase().includes(query.trim().toLowerCase())):[];
  function jump(key){setQuery('');navigate(key)}
  function select(action) {
    setExpanded(false);
    action();
  }
  return <>
    <header className={styles.rail} data-collapsed={collapsed}>
      <div className={styles.brand}><img src="/studio/skydio-logo.png" alt="Skydio"/><b>PM</b><Button size="icon" variant="ghost" aria-label="Menu modul" aria-expanded={expanded} aria-controls="pm-modules" onClick={()=>setExpanded(!expanded)}><Menu size={18}/></Button></div>
      <small className={styles.navCaption}>Ruang kerja</small><nav id="pm-modules" aria-label="Modul" data-expanded={expanded}>
        {allowed.map(key=>{
          const Icon=icons[key];
          if(account)return <Button key={key} variant="ghost" asChild><Link href={pmPath(key)} onClick={()=>setExpanded(false)} aria-current={active===key&&!inSettings?'page':undefined}><Icon size={16}/>{title(key)}</Link></Button>;
          return <Button key={key} variant="ghost" aria-current={active===key&&!inSettings?'page':undefined} onClick={()=>select(()=>navigate(key))}><Icon size={16}/>{title(key)}</Button>;
        })}
        {settings&&<Button className={styles.settingsLink} variant="ghost" aria-current={inSettings?'page':undefined} onClick={()=>select(openSettings)}><ShieldCheck size={16}/>Settings</Button>}
      </nav><small className={styles.railFoot}>Skydio Production Management</small>
    </header>
    <div className={styles.commandBar}>
      <div className={styles.searchBar}><Button variant="ghost" size="icon" className={styles.collapse} aria-label={collapsed?'Tampilkan sidebar':'Sembunyikan sidebar'} aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><PanelLeft size={16}/></Button>
        <form onSubmit={e=>{e.preventDefault();if(matches.length)jump(matches[0])}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQuery('')}}>
          <Search size={15}/><input aria-label="Cari modul di ruang kerja" placeholder="Cari di ruang kerja…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
          {query.trim()&&<div className={styles.results}>{matches.length?matches.map(k=><button type="button" key={k} onClick={()=>jump(k)}>{title(k)}</button>):<small>Modul tidak ditemukan.</small>}</div>}
        </form></div>
      <div>{loaded&&<><small>Diperbarui {loaded} WIB</small><Button variant="ghost" size="icon" aria-label="Muat ulang" onClick={refresh}><RefreshCw size={15}/></Button></>}
      {user&&<DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" className={styles.userButton}>
        {account?.avatar?.startsWith('data:image/webp;base64,')?<img src={account.avatar} alt=""/>:<i>{user.slice(0,1).toUpperCase()}</i>}<span><strong>{user}</strong><small>{settings?"Super Admin":"Anggota"}</small></span><ChevronDown size={13}/>
      </Button></DropdownMenuTrigger><DropdownMenuContent align="end" className={styles.userMenu}>
        <DropdownMenuItem onSelect={()=>(account||window.parent.skydioERP).profile()}><UserRound/>Profil & avatar</DropdownMenuItem>
        <DropdownMenuItem onSelect={()=>(account||window.parent.skydioERP).logout()}><LogOut/>Keluar</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>}</div>
    </div>
  </>;
}

