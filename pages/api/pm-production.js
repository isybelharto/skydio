import {supabaseRequest} from './landing-admin';
import {schema,collection,translate} from '../../lib/pm-production';

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  const token=req.headers.authorization;
  if(!/^Bearer [\w.-]+$/.test(token||''))return res.status(401).end();
  const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
  async function db(path,options={}){
    const result=await supabaseRequest(path,{...options,headers:{Authorization:token,'Content-Type':'application/json',Prefer:'return=representation'}});
    if(!result.ok)fail(result.status,'Permintaan database gagal.');
    return result.json();
  }
  try{
    const user=await db('/auth/v1/user');
    if(user.email?.toLowerCase()==='skyadmin@skydio.id'||!(await db('/rest/v1/erp_ceo?select=user_id&user_id=eq.'+user.id)).length)fail(403,'Akses pengelola proyek diperlukan.');
    const base='/rest/v1/project_studio_documents', filter='owner_id=eq.'+user.id;
    const docs=Object.fromEntries((await db(base+'?'+filter+'&select=document,payload,revision')).map(row=>[row.document,row]));
    const studio=docs.studio?.payload||{},production=docs.production?.payload||{},team=docs.team?.payload||[];
    const revisions={studio:docs.studio?.revision||0,production:docs.production?.revision||0};
    const id=req.method==='GET'?req.query.project:req.body?.project;
    const project=(studio.clientProjects||[]).find(p=>p.id===id&&!p.archivedAt);
    if(id&&!project)fail(404,'Proyek tidak ditemukan.');
    if(req.method==='GET'){
      const rows={Personel:team.map(r=>({id:r.id,Nama:r.name}))};
      for(const kind of Object.keys(schema)){
        if(project||['Proyek','Direktori'].includes(kind))rows[kind]=collection(studio,production,id,kind)
          .filter(row=>kind!=='Proyek'||!row.archivedAt).map(r=>translate(kind,r));
      }
      return res.json({rows,revisions});
    }
    if(req.method!=='POST')return res.status(405).end();
    const {kind,record,revision}=req.body||{};
    if(!Object.hasOwn(schema,kind)||!record||typeof record!=='object')fail(400,'Jenis catatan tidak valid.');
    if(!project&&!['Proyek','Direktori'].includes(kind))fail(400,'Pilih proyek.');
    const doc=['Proyek','Direktori','Dokumen'].includes(kind)?'studio':'production';
    if(revision!==revisions[doc])fail(409,'Data berubah. Muat ulang sebelum menyimpan.');
    const entries=collection(studio,production,id,kind),old=entries.find(r=>r.id===record.id);
    if(record.id&&(!old||(kind==='Proyek'&&old.archivedAt)))fail(404,'Catatan tidak ditemukan.');
    const clean={};
    for(const [label,type] of schema[kind].fields){
      if(!(label in record))continue;
      const v=record[label];
      if(type==='file'){
        if(v && !(typeof v==='object'&&/^asset-[a-f\d-]{36}$/i.test(v.key)&&typeof v.name==='string'))fail(400,'Berkas tidak valid.');
      }else if(type==='number'){if(!Number.isFinite(v)||v<0)fail(400,'Angka tidak valid.')}
      else if(typeof v!=='string'||v.length>10000||(Array.isArray(type)&&v&&!type.includes(v)))fail(400,'Nilai tidak valid: '+label);
      clean[label]=v;
    }
    if(!String(clean[schema[kind].fields[0][0]]||'').trim())fail(400,'Lengkapi identitas catatan.');
    if(clean.Mulai&&clean.Tenggat&&clean.Tenggat<clean.Mulai)fail(400,'Periksa tenggat proyek.');
    if(kind==='Episode'&&(clean['Keyframe selesai']>clean['Total shotlist']||(clean['Tanggal QC akhir']&&!clean['Durasi lolos QC'])))fail(400,'Periksa jumlah shot dan durasi lolos QC.');
    const row={...old,...translate(kind,clean,true),id:old?.id||crypto.randomUUID()};
    if(kind==='Proyek'){
      const client=studio.clients?.find(r=>r.id===row.clientId);
      if(!client && !(old?.client&&!old.clientId))fail(400,'Pilih client terlebih dahulu.');
      row.client=client?.name||old.client;row.documents??=[];row.confirmed=true;
    }
    if(kind==='Dokumen'&&!old?.key&&!clean.Dokumen?.key)fail(400,'Pilih dokumen untuk diunggah.');
    if(kind==='Dokumen'&&clean.Dokumen){row.key=clean.Dokumen.key;row.name=clean['Nama dokumen'];}
    if(kind==='Storyline'&&req.body.clip){
      const file=req.body.clip.Video;
      if(!file||!/^asset-[a-f\d-]{36}$/i.test(file.key)||typeof file.type!=='string'||!file.type.startsWith('video/')||typeof file.name!=='string')fail(400,'Unggah berkas video.');
      const clips=collection(studio,production,id,'Video Generated');
      const version=clips.filter(r=>r['Plot sumber']===row.id).reduce((v,r)=>Math.max(v,Number(r.Versi)||0),0)+1;
      clips.push({id:crypto.randomUUID(),'Nama klip':file.name,'Plot sumber':row.id,'Snapshot prompt':row.Prompt,Video:file,Versi:version,QC:'Menunggu'});
    }
    if(old)Object.assign(old,row);else entries.push(row);
    const payload=doc==='studio'?studio:production;
    const result=revision?await db(base+'?'+filter+'&document=eq.'+doc+'&revision=eq.'+revision,{method:'PATCH',body:JSON.stringify({payload,revision:revision+1})}):await db(base,{method:'POST',body:JSON.stringify({owner_id:user.id,document:doc,payload})});
    if(!result.length)fail(409,'Catatan sudah berubah.');
    return res.json({id:row.id});
  }catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Koneksi database belum tersedia.'})}
}


