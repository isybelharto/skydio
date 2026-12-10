import { supabaseRequest } from './landing-admin';

const memberActions = new Set(['open','beat','close']);
const adminActions = new Set(['list','create','credentials','history']);

export default async function pmAccount(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!['GET','POST'].includes(req.method)) return res.status(405).end();
  const authorization=req.headers.authorization || '';
  if (!/^Bearer [\w.-]+$/.test(authorization)) return res.status(401).json({error:'Masuk kembali ke PM.'});
  const headers={Authorization:authorization};
  try {
    const identity=await supabaseRequest('/auth/v1/user',{headers});
    if(!identity.ok)return res.status(identity.status>=500?503:401).json({error:'Sesi PM tidak valid.'});
    const user=await identity.json();
    const email=user.email?.toLowerCase();
    if(user.is_anonymous||!user.id||email==='skyadmin@skydio.id')return res.status(403).json({error:'Akun ini tidak memiliki akses PM.'});
    let owner=false;
    if(email==='bell@skydio.id'){
      const rows=await supabaseRequest('/rest/v1/erp_ceo?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{headers});
      if(!rows.ok)throw Error();
      owner=(await rows.json()).length===1;
    }
    const member=user.app_metadata?.pm_team_member===true;
    const denied=()=>res.status(403).json({error:'Akses PM harus diberikan oleh superuser Bell melalui HR.'});
    if(!owner&&!member)return denied();
    if(req.method==='GET'){
      if(!owner){
        const rows=await supabaseRequest('/rest/v1/pm_team_accounts?select=starts_at,expires_at&user_id=eq.'+encodeURIComponent(user.id),{headers});
        if(!rows.ok)throw Error();
        const now=Date.now();
        if(!(await rows.json()).some(r=>Date.parse(r.starts_at)<=now&&now<Date.parse(r.expires_at)))return denied();
      }
      return res.json({owner});
    }
    const action=req.body?.action;
    if(!memberActions.has(action)&&!adminActions.has(action))return res.status(400).json({error:'Tindakan tidak dikenal.'});
    if(adminActions.has(action)?!owner:!member)return denied();
    // The edge function independently verifies the original user's JWT and manager scope.
    const result=await supabaseRequest('/functions/v1/pm-team',{method:'POST',headers:{
      ...headers,'Content-Type':'application/json',Origin:'https://pm.skydio.id'
    },body:JSON.stringify(req.body)});
    return res.status(result.status).json(await result.json());
  }catch{return res.status(503).json({error:'Layanan akun PM belum dapat dihubungi.'})}
}
