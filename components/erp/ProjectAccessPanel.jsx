"use client";

import {Table} from '../ui/table';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Eye,ShieldCheck,UserPlus,Users} from 'lucide-react';
import {Button} from '../ui/button';
import {Input} from '../ui/input';
import {NativeSelect} from '../ui/native-select';
import {projectAccessRoles,restrictedProjectRole,projectAccessPermission,projectAccessDate} from '@/lib/erp/project-access-display.mjs';
import styles from './project-access-panel.module.css';

export default function ProjectAccessPanel({grants,team,busy,onSubmit,onRevoke}){
 const [role,setRole]=useState('member');
 const [edit,setEdit]=useState(false);
 const restricted=restrictedProjectRole(role);
 const selected=projectAccessRoles[role];
 const roleIcon=role==='approver'?ShieldCheck:role==='viewer'?Eye:Users;
 const RoleIcon=roleIcon;
 const name=id=>team.find(member=>member.id===id)?.name||'Personel tidak tersedia';
 const initials=value=>value.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
 function changeRole(event){const next=event.target.value;setRole(next);if(restrictedProjectRole(next))setEdit(false);}
 return <section className={styles.panel} aria-labelledby="project-access-heading">
  <header className={styles.header}>
   <div><div className={styles.titleRow}><h2 id="project-access-heading">Akses proyek</h2><span className={styles.count}>{grants.length} akses</span></div><p>Atur siapa yang dapat melihat, mengelola, dan menyetujui aset proyek ini.</p></div>
   <Button type="button" variant="outline" asChild className="min-h-11 shrink-0"><Link href="/settings/users">Kelola akun login<ArrowUpRight className="size-4" aria-hidden="true"/></Link></Button>
  </header>
  <div className={styles.tableWrap}>
   <Table className={styles.table}>
    <caption className="sr-only">Daftar personel dan hak akses pada proyek ini</caption>
    <thead><tr><th scope="col">Personel</th><th scope="col">Peran akses</th><th scope="col">Izin</th><th scope="col">Berlaku sampai</th><th scope="col" className={styles.action}>Aksi</th></tr></thead>
    <tbody>{grants.length?grants.map(grant=>{
     const memberName=name(grant.member_id);
     return <tr key={grant.id}>
      <td><div className={styles.person}><span className={styles.avatar} aria-hidden="true">{initials(memberName)}</span><span className={styles.personName}>{memberName}</span></div></td>
      <td><span className={styles.role} data-role={grant.project_role}>{projectAccessRoles[grant.project_role]?.label||'Anggota'}</span></td>
      <td><span className={styles.permission}>{projectAccessPermission(grant)}</span>{restrictedProjectRole(grant.project_role)&&<span className={styles.secondary}>Tanpa unduh</span>}</td>
      <td><time dateTime={grant.expires_on}>{projectAccessDate(grant.expires_on)}</time></td>
      <td className={styles.action}><Button type="button" size="sm" variant="ghost" disabled={busy} className="min-h-11 whitespace-nowrap text-destructive hover:text-destructive" aria-label={'Cabut akses '+memberName} onClick={()=>onRevoke(grant.id)}>Cabut akses</Button></td>
     </tr>;
    }):<tr><td colSpan={5} className={styles.empty}>Belum ada akses yang diberikan. Pilih personel dan peran di bawah.</td></tr>}</tbody>
   </Table>
  </div>
  <div className={styles.formSection}>
   <div className={styles.formHeading}><UserPlus className="size-4" aria-hidden="true"/><h3>Berikan akses</h3><span>Gunakan form ini juga untuk memperbarui akses personel.</span></div>
   {team.length?<form onSubmit={onSubmit} onReset={()=>{setRole('member');setEdit(false);}}>
    <fieldset disabled={busy} className={styles.fields}>
     <label htmlFor="project-access-person">Personel<NativeSelect id="project-access-person" name="member" required defaultValue=""><option value="">Pilih personel</option>{team.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</NativeSelect></label>
     <label htmlFor="project-access-role">Peran akses<NativeSelect id="project-access-role" name="role" value={role} onChange={changeRole}>{Object.entries(projectAccessRoles).map(([value,item])=><option key={value} value={value}>{item.label}</option>)}</NativeSelect></label>
     <label htmlFor="project-access-expiry">Berlaku sampai<Input id="project-access-expiry" name="expires" type="date" required/></label>
    </fieldset>
    <div className={styles.formBottom}>
     <div className={styles.formInfo}>
      <p className={styles.roleDescription} aria-live="polite"><RoleIcon className="size-4 shrink-0" aria-hidden="true"/><span>{selected.description}</span></p>
      {!restricted&&<label className={styles.editOption}><input type="checkbox" name="edit" checked={edit} disabled={busy} onChange={event=>setEdit(event.target.checked)}/><span>{role==='manager'?'Izinkan edit data produksi':'Izinkan pembaruan progres'}</span></label>}
     </div>
     <Button type="submit" disabled={busy} className="min-h-11 shrink-0"><UserPlus className="size-4" aria-hidden="true"/>{busy?'Menyimpan…':'Simpan akses'}</Button>
    </div>
   </form>:<p className={styles.empty}>Tambahkan personel di <Link href="/hr" className="text-primary underline">HR</Link> sebelum memberikan akses proyek.</p>}
  </div>
 </section>;
}
