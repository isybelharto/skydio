import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { CircleCheck, Eye, EyeOff } from "lucide-react";
import {useEffect,useState} from 'react';
import {jobs} from '../lib/pm-production';
import styles from '../pages/erp.module.css';

const stamp=v=>v?new Date(v).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'—';
const contractDateFormat = new Intl.DateTimeFormat('id-ID', {dateStyle:'long',timeZone:'UTC'});
const contractDate = value => value && Number.isFinite(Date.parse(value)) ? contractDateFormat.format(new Date(value)) : '—';

export default function TeamWorkspace({data,account,api,reload,manageAccounts=false,allowPasswordReset=false,projectTasks}){
  const [accounts,setAccounts]=useState(null),[edit,setEdit]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [history,setHistory]=useState([]),[more,setMore]=useState(false),[created,setCreated]=useState(null);
  const [notice,setNotice]=useState("");
  const projectMode=Array.isArray(projectTasks);
  const jobOptions=data.jobDesks?.map(({name})=>name)??jobs;
  const currentJob=edit?.member?.job;
  const memberScope=data.team.map(member=>member.id).join(",");
  const canEdit=data.ceo||data.grants.some(g=>g.module==='hr'&&g.can_edit&&!g.project_id);
  const refresh=()=>account.team('list').then(r=>setAccounts(r.accounts));
  useEffect(()=>{if(!manageAccounts||!data.ceo)return;let live=true;const get=()=>account.team('list').then(r=>{if(live)setAccounts(r.accounts)}).catch(e=>{if(live)setError(e.message)});get();const id=setInterval(get,30000);return ()=>{live=false;clearInterval(id)}},[manageAccounts,data.ceo,memberScope]);
  async function run(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
  function open(mode,member,record){if(mode!=='member'&&(!manageAccounts||!data.ceo))return;setEdit({mode,member,record});setCreated(null);setHistory([]);setMore(false);setError('');setNotice("");
    if(mode==='history')run(()=>getHistory(member.id,0));
  }
  async function getHistory(id,offset){const result=await account.team('history',{memberId:id,offset});setHistory(old=>[...(offset?old:[]),...result.sessions]);setMore(result.more)}
  function submit(e){
    e.preventDefault();const form=e.currentTarget,values=Object.fromEntries(new FormData(form));
    run(async()=>{
      if(edit.mode==='member'){await api('POST',{...values,id:edit.member?.id,revision:data.teamRevision,resource:'member'});await reload();setEdit(null)}
      if(edit.mode==='credentials'){
        const result=await account.team('credentials',{memberId:edit.member.id,...values});
        setAccounts(current=>current?.map(row=>row.member_id===edit.member.id?{...row,username:result.username}:row));
        setNotice(values.password?"Kata sandi baru disimpan.":"Username diperbarui.");
        setEdit(null);
        return;
      }
      if(edit.mode==='create'){setCreated(await account.team('create',{memberId:edit.member.id,...values}))}
      if(manageAccounts)await refresh();
    });
  }
  return <section><header className={styles.line}><h2>{projectMode?'Tim proyek':manageAccounts?'Akun ERP':'Personel'}</h2>{!manageAccounts&&canEdit&&<button onClick={()=>open('member')}>Tambah anggota</button>}</header>
    {notice&&<p role="status" className="mb-3 text-sm text-emerald-800">{notice}</p>}
    {error&&!edit&&<p role="alert">{error}</p>}<div className={styles.scroll}>{projectMode&&!data.team.length&&<p>Tambahkan penugasan dari direktori HR untuk menampilkan anggota di sini.</p>}<Table><TableHeader><TableRow>{(manageAccounts?['Nama',...(projectMode?['Peran proyek','Tugas']:['Kontrak','Job desk']),'Username','Status','Total sesi','Login terakhir','Logout terakhir','Akhir kontrak','Aksi']:['Nama','Durasi kontrak','Mulai kontrak','Akhir kontrak','Job desk','Aksi']).map(s=><TableHead key={s}>{s}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{data.team.map(m=>{const a=accounts?.find(r=>r.member_id===m.id);return <TableRow key={m.id}><TableHead>{m.name}</TableHead>{projectMode?<>
      <TableCell>{[...new Set(projectTasks.filter(t=>t.member_id===m.id).map(t=>t.job))].join(", ")||"—"}</TableCell>
      <TableCell>{projectTasks.filter(t=>t.member_id===m.id).length}</TableCell>
    </>:<><TableCell>{m.contract}</TableCell>{!manageAccounts&&<><TableCell>{contractDate(m.contractStart)}</TableCell><TableCell>{contractDate(m.contractEnd)}</TableCell></>}<TableCell>{m.job}</TableCell></>}{manageAccounts&&<><TableCell>{a?.username||'—'}</TableCell><TableCell>{a?<span className="team-presence" data-online={a.active}>{a.active?"Online":"Offline"}</span>:accounts?"Belum ada akun":"—"}</TableCell><TableCell>{a?Math.floor(a.total_seconds/3600)+'j '+Math.floor(a.total_seconds/60%60)+'m':'—'}</TableCell><TableCell>{stamp(a?.last_login)}</TableCell><TableCell>{stamp(a?.last_logout)}</TableCell><TableCell>{stamp(a?.expires_at)}</TableCell></>}
    <TableCell>{!manageAccounts?<button disabled={busy||!canEdit} onClick={()=>open('member',m)}>Edit</button>:a?<div className="team-account-actions">
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={()=>open('history',m)}>Riwayat login</Button>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={()=>open('credentials',m,a)}>Ubah akses</Button>
    </div>:<button disabled={busy||!accounts} onClick={()=>open('create',m)}>Buat akun</button>}</TableCell></TableRow>})}</TableBody></Table></div>
    {edit?.mode==="credentials" ? <CredentialsDialog member={edit.member} username={edit.record.username}
      busy={busy} error={error} onSubmit={submit} canGenerate={allowPasswordReset}
      onClose={()=>{setEdit(null);setError("");}}
    /> : edit?.mode==="create" ? <AccountSecretDialog
      member={edit.member} created={created} busy={busy} error={error} onSubmit={submit}
      onClose={() => { setEdit(null); setCreated(null); setError(""); }}
    /> : edit&&<Dialog open onOpenChange={open=>{if(!open&&!busy){setEdit(null);setCreated(null)}}}><DialogContent aria-describedby={undefined} className="team-dialog" showCloseButton={!busy}>
      <DialogHeader><DialogTitle>{edit.mode==="history"?"Riwayat login":"Personel"}</DialogTitle>{edit.member&&<p>{edit.member.name}</p>}</DialogHeader>
    {edit.mode==='history'?<div style={{maxHeight:320,overflow:'auto'}}><Table><TableHeader><TableRow><TableHead>Login</TableHead><TableHead>Logout</TableHead><TableHead>Menit</TableHead></TableRow></TableHeader><TableBody>{[...history].sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at)).map((r,i)=><TableRow key={i}><TableCell>{stamp(r.started_at)}</TableCell><TableCell>{r.ended_at ? stamp(r.ended_at) : "—"}</TableCell><TableCell>{Math.floor(r.seconds/60)}</TableCell></TableRow>)}</TableBody></Table>{more&&<button disabled={busy} onClick={()=>run(()=>getHistory(edit.member.id,history.length))}>Muat lagi</button>}{!history.length&&!busy&&<p>Belum ada riwayat login.</p>}</div>:<form key={edit.mode+(edit.member?.id||'')} onSubmit={submit}><fieldset disabled={busy}>
    <label>Nama<input name="name" required defaultValue={edit.member?.name}/></label><label>Job desk<select name="job" required defaultValue={currentJob||""}><option value="" disabled>{jobOptions.length?"Pilih Job desk":"Belum ada Job desk"}</option>{currentJob&&!jobOptions.includes(currentJob)&&<option value={currentJob}>{currentJob} (tersimpan)</option>}{jobOptions.map(j=><option key={j}>{j}</option>)}</select></label><label>Durasi kontrak<select name="contract" defaultValue={parseInt(edit.member?.contract)||3}>{[3,6,9,12].map(n=><option key={n} value={n}>{n} bulan</option>)}</select></label>
    <div className="grid gap-2.5 sm:grid-cols-2">
      <label>Mulai kontrak<Input name="contractStart" type="date" lang="id-ID"
        defaultValue={edit.member?.contractStart} required={!edit.member || Boolean(edit.member.contractStart)} /></label>
      <label>Akhir kontrak<Input name="contractEnd" type="date" lang="id-ID"
        defaultValue={edit.member?.contractEnd} required={!edit.member || Boolean(edit.member.contractEnd)} /></label>
    </div>
    <button>Simpan</button></fieldset></form>}
    {error&&<p role="alert">{error}</p>}<button disabled={busy} onClick={()=>{setEdit(null);setCreated(null)}}>Tutup</button></DialogContent></Dialog>}
  </section>;
}

function CredentialsDialog({member,username,busy,error,onSubmit,onClose,canGenerate}) {
  const [name,setName]=useState(username);
  const [password,setPassword]=useState("");
  const [visible,setVisible]=useState(false);
  const [validation,setValidation]=useState("");
  const VisibilityIcon=visible?EyeOff:Eye;
  const visibilityLabel=visible?"Sembunyikan kata sandi baru":"Tampilkan kata sandi baru";
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}>
    <DialogContent className="team-dialog team-account-dialog" showCloseButton={!busy}>
      <DialogHeader className="team-account-header">
        <DialogTitle>Ubah akses login</DialogTitle>
        <DialogDescription>{member.name}</DialogDescription>
      </DialogHeader>
      <form onSubmit={event=>{
        if(new TextEncoder().encode(password).length>72){
          event.preventDefault();
          setValidation("Kata sandi melebihi batas 72 byte. Kurangi panjangnya.");
          return;
        }
        onSubmit(event);
      }}>
        <div className="team-account-fields">
          <label>Username<Input name="username" required maxLength={63} autoComplete="off"
            value={name} onChange={event=>setName(event.target.value)} disabled={busy}/></label>
          <div>
            <div className="team-account-password">
              <label>Kata sandi baru<Input name="password" type={visible?"text":"password"} minLength={12} maxLength={72}
                autoComplete="new-password" aria-describedby="account-password-help" value={password}
                onChange={event=>{setPassword(event.target.value);setValidation("");}} disabled={busy}/></label>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={visibilityLabel} title={visibilityLabel}
                disabled={!password||busy} onClick={()=>setVisible(value=>!value)}><VisibilityIcon aria-hidden="true"/></Button>
            </div>
            <p id="account-password-help" className="mt-1.5 text-xs text-muted-foreground">
              Minimal 12 karakter. Isi kolom ini untuk mengganti kata sandi.
            </p>
            {canGenerate&&<Button type="button" variant="ghost" size="sm" className="mt-1 px-0 text-primary"
              disabled={busy} onClick={()=>{
                setPassword("Sk!"+crypto.randomUUID().replace(/-/g,""));setVisible(true);setValidation("");
              }}>Buat kata sandi otomatis</Button>}
          </div>
          {(validation||error)&&<p role="alert">{validation||error}</p>}
        </div>
        <DialogFooter className="team-account-footer">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={busy||(!password&&name.trim().toLowerCase()===username)}>
            {busy?"Menyimpan…":"Simpan perubahan"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function AccountSecretDialog({ member, created, busy, error, onSubmit, onClose }) {
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;
  const visibilityLabel = visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi";

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="team-dialog team-account-dialog" showCloseButton={!busy}>
      <DialogHeader className="team-account-header">
        <DialogTitle>Buat akun ERP</DialogTitle>
        <DialogDescription>{member.name}</DialogDescription>
      </DialogHeader>
      {created ? <>
        <div className="team-account-fields">
          <p className="team-account-success" role="status">
            <CircleCheck size={17} aria-hidden="true" /> Akun ERP berhasil dibuat
          </p>
          <label>Username<Input readOnly value={created.username} /></label>
          <div className="team-account-password">
            <label>Kata sandi awal<Input readOnly value={created.password} type={visible ? "text" : "password"} autoComplete="off" /></label>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={visibilityLabel} title={visibilityLabel}
              onClick={() => setVisible(value => !value)}>
              <VisibilityIcon aria-hidden="true" />
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <DialogFooter className="team-account-footer">
          <Button type="button" disabled={busy} onClick={onClose}>Selesai</Button>
        </DialogFooter>
      </> : <form onSubmit={onSubmit}>
        <div className="team-account-fields">
          <label>Mulai kontrak<Input name="start" type="date" required disabled={busy} /></label>
          {error && <p role="alert">{error}</p>}
        </div>
        <DialogFooter className="team-account-footer">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Membuat akun…" : "Buat akun"}
          </Button>
        </DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>;
}
