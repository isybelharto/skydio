const DAY=86400000;
export const GANTT_START='2026-12-01';
export const GANTT_END='2027-03-15';
export function dayNumber(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const stamp=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value?stamp/DAY:null;
}
export const isoDay=day=>new Date(day*DAY).toISOString().slice(0,10);
export const ganttDate=value=>dayNumber(value)===null?'—':new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
export function jakartaToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Jakarta'}).formatToParts(now);
 const value=type=>parts.find(part=>part.type===type).value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}
export function ganttAxis(start=GANTT_START,end=GANTT_END){
 const first=dayNumber(start),last=dayNumber(end);
 if(first===null||last===null||last<first)throw Error('Periode tidak valid');
 const days=last-first+1,months=[],weeks=[];
 for(let at=first;at<=last;){
  const date=new Date(at*DAY),month=date.getUTCMonth(),year=date.getUTCFullYear();
  const stop=Math.min(last+1,Date.UTC(year,month+1,1)/DAY);
  months.push({offset:at-first,days:stop-at,label:new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(date)});at=stop;
 }
 for(let at=first;at<=last;){
  const weekday=new Date(at*DAY).getUTCDay(),span=weekday===1?7:(8-weekday)%7;
  const stop=Math.min(last+1,at+span);
  weeks.push({offset:at-first,days:stop-at,label:new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(at*DAY))});at=stop;
 }
 return {first,last,days,months,weeks};
}
export function ganttRange(start,end,axis=ganttAxis()){
 const a=dayNumber(start),b=dayNumber(end);
 if(a===null||b===null)return {issue:'Tanggal belum lengkap',duration:null};
 if(b<a)return {issue:'Selesai mendahului mulai',duration:null};
 const left=Math.max(a,axis.first),right=Math.min(b,axis.last);
 return {issue:'',duration:b-a+1,offset:left-axis.first,span:Math.max(0,right-left+1),outside:b<axis.first||a>axis.last,clipped:a<axis.first||b>axis.last};
}
export function ganttEpisodes(rows=[],members=[],scenes=[]){
 return rows.map(row=>({id:row.id,number:String(row.Episode??row.title??''),title:row.Judul||'Tanpa judul',start:row.Mulai??row.start??'',end:row['Target finished']??row.due??'',pic:row.PIC??row.pic??'',picName:members.find(m=>m.id===(row.PIC??row.pic))?.name||'PIC belum tersedia',scenes:scenes.filter(s=>s.Episode===row.id).length})).sort((a,b)=>a.number.localeCompare(b.number,'id',{numeric:true}));
}
export function scheduleError(start,end){
 const a=dayNumber(start),b=dayNumber(end);
 if(a===null||b===null)return 'Isi tanggal mulai dan selesai yang valid.';
 if(b<a)return 'Tanggal selesai harus sama atau setelah tanggal mulai.';
 if(a<dayNumber(GANTT_START)||b>dayNumber(GANTT_END))return 'Jadwal harus berada pada 1 Desember 2026–15 Maret 2027.';
 return '';
}
export const timelinePhases=['Pre-Production','Production','Post-Production'];
export function ganttActivities(episodes=[],activities=[],members=[],scenes=[]){
 const production=ganttEpisodes(episodes,members,scenes).map(row=>({...row,kind:'Episode',phase:'Production',code:'EP'+row.number.padStart(2,'0'),status:'Terjadwal',range:ganttRange(row.start,row.end)}));
 const tasks=activities.map(row=>{
  const phase=timelinePhases.includes(row.Fase)?row.Fase:'Production';
  const start=row.Mulai||'',end=row.Tenggat||'';
  return {id:row.id,kind:'Timeline',phase,number:String(row.Urutan||1),code:(phase==='Pre-Production'?'PRE':phase==='Post-Production'?'POST':'PROD')+String(row.Urutan||1).padStart(2,'0'),title:row.Milestone||'Aktivitas',pic:row.PIC||'',picName:members.find(m=>m.id===row.PIC)?.name||'PIC belum ditentukan',start,end,status:row.Status||'Terjadwal',range:!start&&!end?{issue:'',unscheduled:true,duration:null}:ganttRange(start,end)};
 });
 return [...production,...tasks].sort((a,b)=>timelinePhases.indexOf(a.phase)-timelinePhases.indexOf(b.phase)||a.number.localeCompare(b.number,'id',{numeric:true}));
}
