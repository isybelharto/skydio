import { supabaseRequest } from './landing-admin';
import { modules } from '../../lib/erp-model';
import { readPricing } from '../../lib/pricing-catalog';
import { quotationMessage, draftMessage, sendQuotation, mailReady, validRecipient } from '../../lib/boq-mail.mjs';
import { personnelContractDates } from '../../lib/erp/personnel-contract.mjs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const failure = (code, message) => Object.assign(new Error(message), {code});
export default async function handler(req,res) {
  if (process.env.NODE_ENV === "development" &&
      process.env.ERP_DEV_MOCK_AUTH === "1") {
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(503).json({
      error: "API lama dinonaktifkan selama pengujian mock ERP."
    });
  }
  res.setHeader('Cache-Control','private, no-store');
  const token = req.headers.authorization || '';
  if (!/^Bearer [\w.-]+$/.test(token)) return res.status(401).json({error:'Masuk kembali ke PM.'});
  async function request(path, options={}) {
    const result = await supabaseRequest(path,{...options,headers:{Authorization:token,'Content-Type':'application/json',Prefer:'return=representation',...options.headers}});
    if (!result.ok) {
      const messages = {401:'Sesi telah berakhir.',403:'Akses ditolak.',409:'Data sudah ada atau akun anggota belum tersedia.',400:'Periksa data yang diisi.'};
      throw failure(messages[result.status] ? result.status : 502, messages[result.status] || 'Supabase belum dapat melayani permintaan.');
    }
    return result.json();
  }
  async function list(table,query) {
    const rows=[];
    for(let offset=0;;offset+=500) {
      const next=await request('/rest/v1/'+table+'?'+query+'&limit=500&offset='+offset);
      rows.push(...next);
      if(next.length<500) return rows;
    }
  }
  try {
    const user=await request('/auth/v1/user');
    if(user.email?.toLowerCase()==='skyadmin@skydio.id') throw failure(403,'Akun ini khusus ADM.');
    const ceo=(await request('/rest/v1/erp_ceo?select=user_id&user_id=eq.'+user.id)).length===1;
    const grants=await list('erp_module_grants','select=*&order=id');
    if(!ceo && (user.app_metadata?.pm_team_member!==true || !grants.length)) throw failure(403,'Belum ada penugasan modul ERP untuk akun ini.');
    const hrGrant=grants.find(g=>g.module==='hr'&&!g.project_id);
    if(req.method==='GET') {
      const [items,documents,catalog,history]=await Promise.all([
        list('erp_work_items','select=*&order=created_at.desc,id'),
        ceo ? request('/rest/v1/project_studio_documents?select=document,payload,revision&owner_id=eq.'+user.id) : hrGrant?request('/rest/v1/project_studio_documents?select=document,payload,revision&document=eq.team&owner_id=eq.'+hrGrant.manager_id):[],
        ceo || grants.some(g=>g.module==='sales') ? readPricing().catch(()=>null) : [],
        ceo ? request('/rest/v1/erp_access_history?select=action,recorded_at,previous_grant,current_grant&order=id.desc&limit=50') : []
      ]);
      const docs=Object.fromEntries(documents.map(r=>[r.document,r.payload]));
      const studio=docs.studio || {}, production=docs.production || {};
      const units=[...(production.units||[]).map(u=>({...u,scope:''})),...Object.entries(production.clientProduction||{}).flatMap(([scope,p])=>(p.units||[]).map(u=>({...u,scope})))];
      return res.json({username:user.email.split('@')[0],ceo,grants,items,catalog,history,mailReady:mailReady(),
        teamRevision:documents.find(r=>r.document==='team')?.revision||0,projects:(studio.clientProjects || []).filter(row=>!row.archivedAt).map(({id,name,client,value,start,end,confirmed})=>({id,name,client,value,start,end,confirmed})),
        clients:studio.clients || [],team:(docs.team || []).map(({id,name,contract,job,contractStart,contractEnd})=>({id,name,contract,job,contractStart,contractEnd})),
        units:units.map(({id,title,runtime,lockDate,status,due,scope})=>({id,title,runtime,lockDate,status,due,scope})),
        website:process.env.SKYDIO_ADMIN_ORIGIN || '/admin/landing'});
    }
    if(!['POST','PATCH','DELETE'].includes(req.method)) return res.status(405).end();
    const body=req.body || {};
    if(body.resource==='boq-mail'){
      if(req.method!=='POST'||!uuid.test(body.id)||!validRecipient(body.to)||!['draft','send'].includes(body.action)) throw failure(400,'Periksa BOQ dan satu alamat email tujuan.');
      const [row]=await request('/rest/v1/erp_work_items?select=*&id=eq.'+body.id+'&module=eq.sales&kind=eq.BOQ');
      if(!row || (!ceo && !grants.some(g=>g.module==='sales'&&g.can_edit&&(!g.project_id||g.project_id===row.project_id)))) throw failure(403,'Izin Sales diperlukan.');
      if(row.status!=='Disetujui'||row.revision!==body.revision) throw failure(409,'Muat ulang dan pilih revisi BOQ yang sudah disetujui.');
      const message=quotationMessage(row,body.to,process.env.SKYDIO_MAIL_FROM || process.env.SKYDIO_SMTP_USER);
      if(body.action==='draft') return res.json({eml:await draftMessage(message)});
      const messageId=await sendQuotation(row,message,user.id);
      return res.json({messageId});
    }
    if(body.resource==='member'){
      if((!ceo&&!hrGrant?.can_edit)||req.method!=='POST')throw failure(403,'Izin edit personel diperlukan.');
      if(Object.keys(body).some(k=>!['resource','id','name','job','contract','revision','contractStart','contractEnd'].includes(k)))throw failure(400,'Form HR hanya menerima data personel.');
      const {jobs}=await import('../../lib/pm-production');
      if(typeof body.name!=='string'||!body.name.trim()||body.name.length>180||!jobs.includes(body.job)||!['3','6','9','12'].includes(body.contract))throw failure(400,'Periksa data anggota.');
      const dates=personnelContractDates(body);
      if(!dates)throw failure(400,'Isi tanggal mulai dan akhir kontrak. Tanggal akhir minimal sama dengan tanggal mulai.');
      if(!ceo){
        const saved=await request('/rest/v1/rpc/erp_hr_save_personnel',{method:'POST',body:JSON.stringify({member:body.id||null,person_name:body.name,job:body.job,months:Number(body.contract),expected:body.revision,
          ...(dates.contractStart?{starts_on:dates.contractStart,ends_on:dates.contractEnd}:{})})});
        if(!saved)throw failure(409,'Data tim berubah. Muat ulang.');return res.json({saved:true});
      }
      const base='/rest/v1/project_studio_documents',filter='owner_id=eq.'+user.id+'&document=eq.team';
      const [doc]=await request(base+'?select=payload,revision&'+filter);
      if((doc?.revision||0)!==body.revision)throw failure(409,'Data tim berubah. Muat ulang.');
      const members=doc?.payload||[],old=members.find(m=>m.id===body.id);
      if(body.id&&!old)throw failure(404,'Anggota tidak ditemukan.');
      const member={...old,id:old?.id||crypto.randomUUID(),name:body.name.trim(),contract:body.contract+' bulan',job:body.job,...dates};
      if(old)Object.assign(old,member);else members.push(member);
      const saved=doc?await request(base+'?'+filter+'&revision=eq.'+doc.revision,{method:'PATCH',body:JSON.stringify({payload:members,revision:doc.revision+1})}):await request(base,{method:'POST',body:JSON.stringify({owner_id:user.id,document:'team',payload:members})});
      if(!saved.length)throw failure(409,'Data tim berubah. Muat ulang.');
      return res.json({id:member.id});
    }
    const grant=body.resource==='grant';
    if((grant || req.method==='DELETE') && !ceo) throw failure(403,'Hanya Bell dapat menjalankan tindakan ini.');
    const table=grant?'erp_module_grants':'erp_work_items';
    let query='',data;
    if(req.method!=='POST'){
      if(!uuid.test(body.id)) throw failure(400,'Identitas tidak valid.');
      query='?id=eq.'+body.id;
      if(!grant){
        if(!Number.isSafeInteger(body.revision)) throw failure(400,'Versi tidak tersedia.');
        query+='&revision=eq.'+body.revision;
      }
    }
    if(req.method!=='DELETE') {
      const module=Object.hasOwn(modules,body.module) && modules[body.module];
      if(!module?.kinds && !(grant&&body.module==='hr'&&!body.project_id)) throw failure(400,'Modul tidak valid.');
      if(grant){
        if(!uuid.test(body.member_id) || !/^\d{4}-\d{2}-\d{2}$/.test(body.expires_on)) throw failure(400,'Pilih anggota dan akhir akses.');
        data={member_id:body.member_id,module:body.module,project_id:body.project_id || '',expires_on:body.expires_on,can_edit:body.can_edit===true};
      }else{
        if(!module.kinds.includes(body.kind) || !module.statuses.includes(body.status) || !body.title?.trim()) throw failure(400,'Lengkapi judul, jenis dan status.');
        if(body.module==='sales' && ['Disetujui','Dikirim','Menang'].includes(body.status) && !ceo) throw failure(403,'Persetujuan komersial memerlukan Bell.');
        data=Object.fromEntries(['module','kind','title','status','party','project_id','due_date','amount','paid','notes'].map(k=>[k,body[k]]));
        if(['Invoice','BOQ'].includes(body.kind)) {
          data.lines=body.lines || [];
          if(body.source_id) {
            if(!uuid.test(body.source_id)) throw failure(400,'Sumber BOQ tidak valid.');
            data.source_id=body.source_id;
          }
        }
      }
    }
    const rows=await request('/rest/v1/'+table+query,{method:req.method,body:data && JSON.stringify(data)});
    if(!rows.length) throw failure(409,'Data berubah atau akses berakhir. Muat ulang.');
    return res.json({id:rows[0].id});
  }catch(error){return res.status(error.code >=400 && error.code<=599 ? error.code : 503).json({error:error.code >=400 && error.code<=599 ? error.message : 'Data ERP belum dapat dimuat.'});}
}


