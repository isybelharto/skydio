let websiteBlock='', websiteCategory='', websiteLanguage='Indonesia';
const websiteDrafts=new Map();

function importWebsite(){
  areas.Website=['Ringkasan website','Beranda','Portofolio','Model Bisnis','Harga','FAQ','Riwayat publikasi'];
  schema.Portofolio.fields.push(memo('Deskripsi'));
  if(work.websiteImport===1)return;
  for(const [page,blocks] of Object.entries(websiteSource.pages)){
    for(const b of blocks)work.Halaman.push({id:page+'-'+b.key,Halaman:page,'Blok konten':b.id,Indonesia:b.id,Inggris:b.en,bilingual:b.bilingual,Status:'Terbit',published:{id:b.id,en:b.en}});
  }
  for(const [index,s] of websiteSource.pricing.entries())work.Harga.push({id:'catalog-'+index,Layanan:s.name,Kategori:s.category,Satuan:s.unit,'Harga dasar':s.price,Minimum:s.duration,Kesulitan:s.difficulty});
  for(const s of websiteSource.portfolio){
    const media=(source,type)=>({source,type,name:source.split('/').pop()});
    work.Portofolio.push({id:'legacy-film-'+s.order,imported:true,Judul:s.title,Deskripsi:s.description,Kategori:s.category,Thumbnail:media(s.thumbnail,'image/jpeg'),Video:media(s.video,'video/mp4'),Urutan:s.order,Unggulan:s.featured?'Ya':'Tidak',Status:s.published?'Terbit':'Draft'});
  }
  work.websiteImport=1;
  persist('Website · impor editor lokal','Landing page Skydio');
}
function sourcePreview(f){
  if(!/^assets\/portfolio\/(covers|videos)\/[^/\\]+$/.test(f.source))return '';
  const url=esc((location.protocol==='file:'?websiteSource.mediaRoot:'/')+f.source.split('/').map(encodeURIComponent).join('/'));
  return (f.type.startsWith('image')?'<img class="thumb" src="'+url+'" alt="">':'<video controls preload="none" src="'+url+'"></video>')+'<a href="'+url+'" target="_blank" rel="noopener">'+esc(f.name)+'</a>';
}
function websiteView(){
  if(tab==='Ringkasan website'||tab==='Halaman')return panel('Halaman publik',tableHead(['Halaman','Konten',''],Object.keys(websiteSource.pages).map(p=>'<tr><td>'+esc(p)+'</td><td>'+work.Halaman.filter(r=>r.Halaman===p).length+' blok</td><td>'+button('Kelola',call('viewTab',p))+'</td></tr>').join('')));
  if(tab==='Portofolio'){
    const list='Karya tersedia',add='Tambah baru';
    return segment([list,add],list)+(subView===add?panel('Tambah karya',button('Tambah karya dan unggah media',call('edit','Portofolio'),true)):register('Portofolio',work.Portofolio.slice().sort((a,b)=>a.Urutan-b.Urutan),false));
  }
  if(tab==='Harga'){
    const wording='Detail teks',settings='Pengaturan harga';
    if(subView===settings){
      const cats=[...new Set(work.Harga.map(r=>r.Kategori))];
      return segment([wording,settings],wording)+'<label class="choose">Kategori <select onchange="websiteCategory=this.value;paint()">'+options(cats,websiteCategory,'Semua kategori')+'</select></label>'+register('Harga',work.Harga.filter(r=>!websiteCategory||r.Kategori===websiteCategory),false);
    }
    return segment([wording,settings],wording)+wordingView(tab);
  }
  return wordingView(tab);
}
function wordingView(page){
  const q=$('search').value.trim().toLowerCase(),all=work.Halaman.filter(r=>r.Halaman===page);
  const rows=all.filter(r=>[r.Indonesia,r.Inggris].some(v=>String(v||'').toLowerCase().includes(q)));
  const chosen=rows.find(r=>r.id===websiteBlock)||rows[0];
  if(!chosen)return note('Tidak ada blok yang cocok dengan pencarian.');
  websiteBlock=chosen.id;
  const data=websiteDrafts.get(chosen.id)||chosen;
  const languages=chosen.bilingual||chosen.Inggris?['Indonesia','Inggris']:['Indonesia'];
  const list=rows.map(r=>'<button type="button" aria-pressed="'+(r===chosen)+'" onclick="'+esc(call('selectWebsiteBlock',r.id))+'">'+esc((websiteDrafts.get(r.id)||r).Indonesia)+'</button>').join('');
  const form='<form class="account-form" onsubmit="publishWebsite(event)">'+languages.map(l=>'<label>'+l+'<textarea required maxlength="2000" rows="4" name="'+l+'" oninput="draftWebsite(this)">'+esc(data[l]||'')+'</textarea></label>').join('')+'<div class="actions"><button id="publishCopy" '+(!websiteDrafts.has(chosen.id)?'disabled':'')+' class="btn primary">Publikasikan lokal</button><button type="button" class="btn" onclick="websiteDrafts.delete(websiteBlock);paint()">Batalkan perubahan</button></div></form>';
  const lang=languages.includes(websiteLanguage)?websiteLanguage:'Indonesia';
  return '<div class="web-edit">'+panel('Blok konten · '+rows.length,'<div class="web-blocks">'+list+'</div>')+'<div>'+panel('Edit teks',form)+panel('Pratinjau teks','<p id="webPreview">'+esc(data[lang]||'')+'</p>',languages.length>1?'<select aria-label="Bahasa pratinjau" onchange="websiteLanguage=this.value;paint()">'+options(languages,lang)+'</select>':'')+'</div></div>';
}
function selectWebsiteBlock(id){websiteBlock=id;paint()}
function draftWebsite(field){
  const row=byId('Halaman',websiteBlock),draft={...row,...websiteDrafts.get(row.id),[field.name]:field.value};
  if(row.Indonesia===draft.Indonesia&&row.Inggris===draft.Inggris)websiteDrafts.delete(row.id);else websiteDrafts.set(row.id,draft);
  $('publishCopy').disabled=!websiteDrafts.has(row.id);
  $('webPreview').textContent=draft[websiteLanguage==='Inggris'&&(row.bilingual||row.Inggris)?'Inggris':'Indonesia'];
}
function publishWebsite(event){
  event.preventDefault();const row=byId('Halaman',websiteBlock),draft=websiteDrafts.get(websiteBlock);
  if(!draft||!writable('Halaman'))return;
  const id=draft.Indonesia.trim(),en=(draft.Inggris||'').trim();
  if(!id||((row.bilingual||row.Inggris)&&!en)){alert('Lengkapi teks sebelum publikasi.');return}
  Object.assign(row,{Indonesia:id,Inggris:en,Status:'Terbit',published:{id,en,time:new Date().toISOString()}});
  websiteDrafts.delete(row.id);persist('Halaman · publikasi lokal',row.Halaman+' / '+id.slice(0,55));paint();
}
