"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { assignableModules, moduleGrantOptions } from "@/lib/erp/rbac.mjs";
import { ERP_ROUTES } from "@/lib/erp/routes.mjs";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";

export async function updateAccess(body) {
  const response = await fetch("/api/erp-work", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Perubahan izin gagal disimpan.");
  return result;
}

export default function AccessGrantForm({ members, projects, memberId, initialModule = "" }) {
  const router = useRouter();
  const [module, setModule] = useState(initialModule);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const options = moduleGrantOptions(module);

  async function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setFeedback(null);
    try {
      await updateAccess({
        action: "grant", module, member: memberId || fields.get("member"), expires: fields.get("expires"),
        project: fields.get("project") || "", role: fields.get("role") || "member",
        edit: fields.get("permission") === "edit"
      });
      setFeedback({ message: "Izin akses disimpan." });
      router.refresh();
    } catch (error) {
      setFeedback({ message: error.message, error: true });
    } finally {
      setBusy(false);
    }
  }

  if (!members.length) return <p>Belum ada personel dengan akun ERP. <Link href={ERP_ROUTES.users}>Buka User Management</Link>.</p>;
  return <form className="project-team-form" onSubmit={save}>
    {!memberId && <label>Personel<NativeSelect name="member" defaultValue="" required disabled={busy}>
      <option value="">Pilih personel</option>
      {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
    </NativeSelect></label>}
    <label>Modul<NativeSelect name="module" value={module} required disabled={busy} onChange={event => {
      setModule(event.target.value);
      setFeedback(null);
    }}>
      <option value="">Pilih modul</option>
      {assignableModules.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </NativeSelect></label>
    <label>Berlaku sampai<Input type="date" name="expires" required disabled={busy}/></label>
    {options?.projectRequired && <>
      <label>Proyek<NativeSelect name="project" defaultValue="" required disabled={busy}>
        <option value="">{projects.length ? "Pilih proyek" : "Belum ada proyek"}</option>
        {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
      </NativeSelect></label>
      <label>Peran proyek<NativeSelect name="role" disabled={busy}>
        <option value="member">Anggota</option>
        <option value="manager">Project Manager</option>
      </NativeSelect></label>
    </>}
    <label>Izin<NativeSelect key={module} name="permission" disabled={!options || busy}>
      <option value="read">Baca</option>
      {options?.canEdit && <option value="edit">{options.projectRequired ? "Baca & edit progres" : "Baca & edit personel"}</option>}
    </NativeSelect></label>
    {feedback && <p className="project-team-wide" role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
    <div className="project-team-actions">
      <Button type="submit" disabled={busy || !options || (options.projectRequired && !projects.length)}>
        {busy ? "Menyimpan…" : "Simpan izin"}
      </Button>
    </div>
  </form>;
}

export function RevokeAccess({ id }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function revoke() {
    setBusy(true);
    setError("");
    try {
      await updateAccess({ action: "revoke-access", id });
      router.refresh();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-2">
    {confirming ? <>
      <Button type="button" variant="destructive" size="sm" onClick={revoke} disabled={busy}>
        {busy ? "Mencabut…" : "Ya, cabut"}
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { setConfirming(false); setError(""); }}>Batal</Button>
    </> : <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>Cabut</Button>}
    {error && <span className="whitespace-normal" role="alert">{error}</span>}
  </div>;
}
