"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { prepareProfileAvatar } from "@/lib/profile-avatar.mjs";

async function saveProfile(body) {
  const response = await fetch("/api/erp-auth/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Perubahan profil gagal disimpan.");
  return result;
}

function Notice({ notice }) {
  return notice && <p role={notice.error ? "alert" : "status"}>{notice.message}</p>;
}

export default function ProfileSettings({ username, initialAppearance }) {
  const [appearance, setAppearance] = useState(initialAppearance);
  const [displayName, setDisplayName] = useState(initialAppearance.displayName);
  const [avatar, setAvatar] = useState(undefined);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const avatarPreview = avatar === undefined ? appearance.avatar : avatar;

  async function chooseAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProfileBusy(true);
    setProfileNotice(null);
    try {
      setAvatar(await prepareProfileAvatar(file));
    } catch (error) {
      setProfileNotice({ error: true, message: error.message || "Gambar tidak dapat dibuka." });
    } finally {
      setProfileBusy(false);
    }
  }

  async function updateAppearance(event) {
    event.preventDefault();
    const body = { operation: "appearance" };
    if (displayName.trim() !== appearance.displayName) body.displayName = displayName;
    if (avatar !== undefined) body.avatar = avatar;
    setProfileBusy(true);
    setProfileNotice(null);
    try {
      const saved = await saveProfile(body);
      setAppearance(saved);
      setDisplayName(saved.displayName);
      setAvatar(undefined);
      setProfileNotice({ message: "Profil berhasil disimpan." });
    } catch (error) {
      setProfileNotice({ error: true, message: error.message });
    } finally {
      setProfileBusy(false);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (fields.get("password") !== fields.get("confirm")) {
      setPasswordNotice({ error: true, message: "Konfirmasi kata sandi baru belum cocok." });
      return;
    }
    setPasswordBusy(true);
    setPasswordNotice(null);
    try {
      await saveProfile({ operation: "password", currentPassword: fields.get("currentPassword"), password: fields.get("password") });
      form.reset();
      window.location.replace("/login?password=updated");
    } catch (error) {
      setPasswordNotice({ error: true, message: error.message });
      setPasswordBusy(false);
    }
  }

  const passwordType = showPassword ? "text" : "password";
  return <div className="erp-profile-grid">
    <section>
      <h2>Profil</h2>
      <form className="erp-profile-form" onSubmit={updateAppearance}>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar className="size-14">
            {avatarPreview && <AvatarImage src={avatarPreview} alt=""/>}
            <AvatarFallback>{(displayName.trim() || username).slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          {avatarPreview && <Button variant="outline" size="sm" type="button" disabled={profileBusy} onClick={() => setAvatar(null)}>Hapus avatar</Button>}
        </div>
        <label>Ganti avatar<Input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="erp-avatar-hint"
          disabled={profileBusy} onChange={chooseAvatar}/></label>
        <p id="erp-avatar-hint" className="text-muted-foreground">JPG, PNG, atau WebP. Maksimal 5 MB.</p>
        <label>Nama tampilan<Input value={displayName} maxLength={80} autoComplete="nickname" disabled={profileBusy}
          onChange={event => setDisplayName(event.target.value)}/></label>
        <Notice notice={profileNotice}/>
        <Button type="submit" disabled={profileBusy || (avatar === undefined && displayName.trim() === appearance.displayName)}>Simpan profil</Button>
      </form>
    </section>
    <section>
      <h2>Keamanan</h2>
      <form className="erp-profile-form" onSubmit={updatePassword}>
        <label>Kata sandi saat ini<Input name="currentPassword" type={passwordType} autoComplete="current-password" required disabled={passwordBusy}/></label>
        <label>Kata sandi baru<Input name="password" type={passwordType} autoComplete="new-password" minLength={12} maxLength={72} required
          aria-describedby="erp-password-hint" disabled={passwordBusy}/></label>
        <p id="erp-password-hint" className="text-muted-foreground">Minimal 12 karakter. Anda akan diminta masuk kembali setelah menyimpan.</p>
        <label>Ulangi kata sandi baru<Input name="confirm" type={passwordType} autoComplete="new-password" required disabled={passwordBusy}/></label>
        <label className="erp-profile-option"><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)}/> Tampilkan kata sandi</label>
        <Notice notice={passwordNotice}/>
        <Button type="submit" disabled={passwordBusy}>{passwordBusy ? "Menyimpan…" : "Ubah kata sandi"}</Button>
      </form>
    </section>
  </div>;
}
