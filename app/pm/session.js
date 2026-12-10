import { prepareProfileAvatar } from "../../lib/profile-avatar.mjs";

const sessionKey = 'project-studio-supabase-session';

export function makePmSession(url, publishableKey) {
  let session, renewing;
  async function request(path, { method = 'GET', body, token } = {}) {
    const response = await fetch(url + path, {
      method, cache: 'no-store',
      headers: { apikey: publishableKey, ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body)
    });
    if (!response.ok) {
      const message = response.status === 429 ? 'Terlalu banyak percobaan. Coba kembali nanti.'
        : response.status === 403 ? 'Akses PM ditolak atau kontrak telah berakhir.'
        : response.status === 400 || response.status === 401 ? 'Periksa kredensial atau masuk kembali.' : 'Supabase belum dapat melayani permintaan.';
      throw Object.assign(new Error(message), { status: response.status });
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  function retain(value) {
    session = {...value, expires_at: value.expires_at || Date.now()/1000 + value.expires_in};
    sessionStorage.setItem(sessionKey, JSON.stringify(session));
  }
  function clear() { session = null; sessionStorage.removeItem(sessionKey); }
  async function token() {
    if (!session) throw new Error('Masuk kembali ke PM.');
    if (session.expires_at > Date.now()/1000 + 60) return session.access_token;
    const current = session;
    renewing ??= request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: current.refresh_token }
    }).then(next => {
      if (session !== current) throw new Error('Sesi telah berubah.');
      retain(next); return next.access_token;
    }).finally(() => { renewing = null; });
    return renewing;
  }
  async function accountRequest(body) {
    const response=await fetch('/api/pm-account',{method:body?'POST':'GET',cache:'no-store',headers:{
      Authorization:'Bearer '+await token(),'Content-Type':'application/json'
    },body:body?JSON.stringify(body):undefined});
    const value=await response.json();
    if(!response.ok)throw Object.assign(new Error(value.error||'Akun PM belum dapat diverifikasi.'),{status:response.status});
    return value;
  }
  async function team(action, details={}) {
    return accountRequest({...details,action});
  }
  async function verify() {
    const user = await request('/auth/v1/user', {token: await token()});
    if (user.email?.toLowerCase() === 'skyadmin@skydio.id') { clear(); throw new Error('Akun skyadmin khusus untuk ADM.'); }
    await accountRequest();
    if (user.app_metadata?.pm_team_member===true) await team('open');
    return user;
  }
  return {
    token, team, clear,
    async media(key, scope) {
      if (scope) {
        const query = new URLSearchParams({"studio-project":scope,"studio-mode":"get",key});
        return request('/functions/v1/asset-storage?'+query,{method:'POST',token:await token()});
      }
      return request('/functions/v1/asset-storage',{method:'POST',token:await token(),body:{mode:'get',key}});
    },
    async upload(file) {
      const key='asset-'+crypto.randomUUID();
      const response=await fetch(url+'/functions/v1/asset-storage?upload='+encodeURIComponent(key),{
        method:'POST',headers:{apikey:publishableKey,Authorization:'Bearer '+await token(),'Content-Type':file.type||'application/octet-stream'},body:file
      });
      if(!response.ok)throw Error('Unggahan Cloudeka gagal (HTTP '+response.status+').');
      return {key,name:file.name,type:file.type,provider:'cloudeka'};
    },
    async restore() {
      const raw = sessionStorage.getItem(sessionKey);
      if (!raw) return null;
      try { session = JSON.parse(raw); return await verify(); }
      catch (e) { if ([400,401,403].includes(e.status) || e instanceof SyntaxError) clear(); throw e; }
    },
    async login(username, password) {
      const name = username.trim().toLowerCase();
      const email = name.includes('@') ? name : name + '@skydio.id';
      if (email === 'skyadmin@skydio.id') throw new Error('Akun skyadmin khusus untuk ADM.');
      retain(await request('/auth/v1/token?grant_type=password', {method:'POST',body:{email,password}}));
      try{return await verify()}catch(error){clear();throw error}
    },

    async updateAvatar(file) {
      const data=await prepareProfileAvatar(file);
      return request('/auth/v1/user',{method:'PUT',token:await token(),body:{data:{pm_avatar:data}}});
    },
    async changePassword(password) {
      await request('/auth/v1/user',{method:'PUT',token:await token(),body:{password}});
    },
    async logout(user) {
      try {
        if (user?.app_metadata?.pm_team_member) await team('close');
      } finally {
        try { await request('/auth/v1/logout?scope=local',{method:'POST',token:await token()}); }
        finally { clear(); }
      }
    }
  };
}




