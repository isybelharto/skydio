import {useState} from 'react';

export default function QuotationMail({row,api,enabled}){
  const [to,setTo]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  async function submit(event){
    event.preventDefault();
    const action=event.nativeEvent.submitter?.value || 'draft';
    if(action==='send'&&!window.confirm('Kirim BOQ revisi '+row.revision+' ke '+to+'?'))return;
    setBusy(true);setNotice('');
    try{
      const response=await api('POST',{resource:'boq-mail',id:row.id,revision:row.revision,to,action});
      if(action==='draft'){
        const bytes=Uint8Array.from(atob(response.eml),ch=>ch.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'message/rfc822'}));
        const a=document.createElement('a');a.href=url;a.download='BOQ-'+row.id+'-v'+row.revision+'.eml';
        a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
        setNotice('Draft email beserta lampiran siap dibuka di aplikasi email.');
      }else setNotice('Server email menerima BOQ. ID pesan '+response.messageId);
    }catch(e){setNotice(e.message);}finally{setBusy(false);}
  }
  return <details><summary>Email penawaran</summary><form onSubmit={submit}><fieldset disabled={busy}>
    <label>Email klien<input type="email" required value={to} onChange={e=>setTo(e.target.value)}/></label>
    <small>Lampiran HTML siap cetak menggunakan BOQ tersimpan revisi {row.revision}.</small>
    <button type="submit" value="draft">Unduh draft email (.eml)</button>
    <button type="submit" value="send" disabled={!enabled}>Kirim melalui SMTP</button>
    {!enabled&&<small>Mailbox pengirim belum dikonfigurasi.</small>}
    <span role="status">{notice}</span></fieldset></form></details>;
}
