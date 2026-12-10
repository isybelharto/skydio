"use client";

import { useState } from "react";
import { ERP_MODULES, ERP_SETTINGS, ERP_SUBMENUS } from "@/lib/erp/routes.mjs";
import { writableMatrixModules } from "@/lib/erp/rbac.mjs";
import { Checkbox } from "../ui/checkbox";
import { NativeSelect } from "../ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { updateAccess } from "./AccessGrantForm";

export default function ModulePermissions({ members, projects, grants, selectedMember }) {
  const [memberId, setMemberId] = useState(
    members.find(member => member.id === selectedMember)?.id ?? members[0]?.id ?? ""
  );
  const [saved, setSaved] = useState(grants);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const member = members.find(item => item.id === memberId);
  const access = saved.filter(grant => grant.member_id === memberId);

  async function toggle(module, project, label, enabled, write=false) {
    setPending(true);
    setFeedback(null);
    try {
      const result=await updateAccess({ action: write?"toggle-module-write":"toggle-module-access", member: memberId, module, project, enabled });
      setSaved(current => {
        const matches=grant=>grant.member_id===memberId&&grant.module===module&&grant.project_id===project;
        if(write)return current.map(grant=>matches(grant)?{...grant,can_edit:result.canEdit}:grant);
        const other = current.filter(grant=>!matches(grant));
        return enabled ? [...other, { member_id: memberId, module, project_id: project, project_label: label }] : other;
      });
      const subject=(write?"Izin tulis ":"Akses ")+label;
      setFeedback({ message: subject+(enabled?" diberikan.":" dicabut.") });
    } catch (error) {
      setFeedback({ message: error.message, error: true });
    } finally {
      setPending(false);
    }
  }

  function grantRow(module,project,label,nested=false) {
    const grant=access.find(item=>item.module===module&&item.project_id===project);
    const canWrite=writableMatrixModules.includes(module);
    const level=grant?.can_edit?(module==="project"?(grant.project_role==="manager"?"Progres tim":"Progres tugas sendiri"):
      module==="hr"?"Tambah dan edit personel":"Buat dan edit sesuai modul"):grant?"Baca":"—";
    return <TableRow key={module+":"+project}>
      <TableHead scope="row" className={nested?"pl-8 font-normal":"font-medium"}>{label}</TableHead>
      <TableCell className="text-center"><Checkbox aria-label={"Baca "+label} checked={!!grant}
        disabled={pending||(!grant&&!member.canGrant)}
        onCheckedChange={enabled=>toggle(module,project,label,enabled===true)}/></TableCell>
      <TableCell className="text-center">{canWrite?
        <Checkbox aria-label={"Izinkan tulis "+label} checked={!!grant?.can_edit}
          disabled={pending||!grant||(!grant.can_edit&&!member.canGrant)}
          onCheckedChange={enabled=>toggle(module,project,label,enabled===true,true)}/>:
        <span className="text-muted-foreground" aria-label="Izin tulis tidak tersedia">—</span>}</TableCell>
      <TableCell className="text-muted-foreground">{level}</TableCell>
    </TableRow>;
  }

  function inheritedRow(key,label,visible,level,nested=false,write=null) {
    return <TableRow key={key}>
      <TableHead scope="row" className={nested?"pl-8 font-normal":"font-medium"}>{label}</TableHead>
      <TableCell className="text-center"><Checkbox aria-label={label} checked={visible} disabled/></TableCell>
      <TableCell className="text-center">{write===null?<span className="text-muted-foreground">—</span>:
        <Checkbox aria-label={"Izin tulis "+label} checked={write} disabled/>}</TableCell>
      <TableCell className="text-muted-foreground">{level}</TableCell>
    </TableRow>;
  }

  const projectScopes=new Map(projects.map(project=>[project.id,project.name]));
  for(const grant of access) {
    if(grant.module==="project"&&grant.project_id&&!projectScopes.has(grant.project_id)){
      projectScopes.set(grant.project_id,grant.project_label||grant.project_id);
    }
  }

  return <section className="grid gap-4">
    <header>
      <h2>Matriks menu</h2>
      <p className="module-note">Centang Baca untuk membuka menu. Centang Izinkan tulis untuk mengaktifkan tindakan yang didukung.</p>
    </header>
    {member ? <>
      <div className="grid max-w-md gap-1.5">
        <label htmlFor="permissions-member" className="font-medium">Pengguna</label>
        <NativeSelect id="permissions-member" value={memberId} disabled={pending} className="bg-background"
          onChange={event => { setMemberId(event.target.value); setFeedback(null); }}>
          {members.map(item => <option value={item.id} key={item.id}>
            {item.name}{item.username ? " · " + item.username : ""}
          </option>)}
        </NativeSelect>
      </div>
      {!member.canGrant && <p className="module-note">Kontrak berakhir. Izin tercatat masih dapat dicabut.</p>}
      <Table aria-label="Matriks akses menu">
        <TableHeader><TableRow><TableHead scope="col">Menu</TableHead><TableHead scope="col" className="w-20 text-center">Baca</TableHead>
          <TableHead scope="col" className="text-center">Izinkan tulis</TableHead>
          <TableHead scope="col">Hak saat ini</TableHead></TableRow></TableHeader>
        <TableBody>
          {grantRow("dashboard","","Dashboard")}
          {ERP_MODULES.flatMap(({id,label})=>{
            if(id==="website")return inheritedRow(id,label,false,"Khusus admin Website dan superuser");
            const grants=access.filter(grant=>grant.module===id);
            if(id==="project")return [
              inheritedRow(id,label,grants.length>0,"Diatur per proyek"),
              ...[...projectScopes].map(([project,name])=>grantRow(id,project,name,true))
            ];
            return [
              grantRow(id,"",label),
              ...(ERP_SUBMENUS[id]??[]).map(item=>inheritedRow(item.path,item.label,
                grants.some(grant=>!item.workspaceOnly||!grant.project_id),"Mengikuti "+label,true,
                grants.some(grant=>grant.can_edit&&(!item.workspaceOnly||!grant.project_id)))),
              ...grants.filter(grant=>grant.project_id).map(grant=>grantRow(id,grant.project_id,grant.project_label||grant.project_id,true))
            ];
          })}
          {inheritedRow("email","Email",false,"Khusus superuser")}
          {inheritedRow("settings","Settings",false,"Khusus superuser")}
          {ERP_SETTINGS.map(item=>inheritedRow(item.id,item.label,false,"Khusus superuser",true))}
          {inheritedRow("profile","My Profile",true,"Akun sendiri")}
          {inheritedRow("logout","Keluar",true,"Semua pengguna")}
        </TableBody>
      </Table>
      <p className="min-h-5" role={feedback?.error ? "alert" : "status"}>
        {pending ? "Menyimpan akses…" : feedback?.message}
      </p>
    </> : <p className="module-empty">Belum ada personel dengan akun ERP.</p>}
  </section>;
}
