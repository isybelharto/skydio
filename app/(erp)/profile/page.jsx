import { requireSession } from "@/lib/erp/auth/page-guard";
import { profileAppearance } from "@/lib/erp/auth/profile.mjs";
import { erpRuntime } from "@/lib/erp/auth/runtime.mjs";
import ModuleHeader from "@/components/erp/ModuleHeader";
import ProfileSettings from "@/components/erp/ProfileSettings";

const roles = { super_admin: "Superuser", website_admin: "Admin Website", employee: "Anggota" };

export default async function Page() {
  const { user, token } = await requireSession();
  const providerUser = await erpRuntime().client.request("/auth/v1/user", { token }).catch(() => null);
  return <div className="erp-work">
    <ModuleHeader title="My Profile" description="Kelola tampilan profil dan keamanan akun Anda."/>
    <section>
      <h2>Informasi akun</h2>
      <dl className="project-facts">
        {[[ "Username", user.username ], [ "Email", user.email ], [ "Peran akun", roles[user.accountType] ]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
    {providerUser ? <ProfileSettings username={user.username} initialAppearance={profileAppearance(providerUser)}/> :
      <section role="alert">Pengaturan profil belum tersedia. Muat ulang halaman untuk mencoba lagi.</section>}
  </div>;
}
