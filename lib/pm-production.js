const filmServices={"AI Film Production":["TV Commercials (TVC)","Corporate Films","Brand Story Films","Company Profile Videos","Product Launch Videos","Documentary Films","Historical Films","Biography Films","Short Films","Feature Films","Mini Series","Educational Films","Tourism Promotion Films","Museum Experience Films"],"Animation & Motion Graphics":["2D Animation","3D Animation","Motion Graphics","Explainer Videos","Character Animation","Kids Educational Animation","Religious & Historical Visualization","Architectural Visualization"],"Enterprise Solutions":["Government Campaigns","Corporate Legacy Films","Investor Presentations","CSR Documentaries","Internal Training Videos","Employer Branding","Digital Transformation Campaigns","AI Media Consulting"],"Commercial & Marketing Content":["Digital Advertising","Social Media Campaigns","YouTube Content","Product Showcase Videos","Event Opening Videos","Event Highlight Videos","Podcast Visualizers","Promotional Campaigns"],"AI Content Creation":["AI Image Generation","AI Video Generation","AI Voice Generation","AI Avatars & Digital Humans","AI Storyboarding","AI Scriptwriting","AI Prompt Engineering","AI Content Localization"]};
const stages=['Script & Shotlist','Asset & Keyframe','I2V Generation','Audio / Voice / Lip-Sync','Upscale, Compositing & Editing','QC & Final Export'];
const formats=['Series · 16:9','Drama Vertikal · 9:16'];
const assetTypes={'Aset Visual Utama':['Character Sheet','Wardrobe / Costume Sheet','Environment / Location Concept','Prop & Vehicle Sheet','Style Reference / Moodboard','UI / Application Interface'],'Aset Perencanaan Adegan':['Storyboard / Keyframe Images','Depth Maps / OpenPose'],'Aset Audio':['Voice Over & Dialogue','Sound Effects (SFX)','Original Score / BGM'],'Aset Pasca-Produksi':['Upscaled Footage','Lip-Sync Layers','LUTs & Film Grain','Title Cards & Credits']};
const jobs=['AI Visual Development Artist','Generative AI Video Specialist','AI Voice & Dialogue Specialist','Video Editor & Post-Production Specialist','Film Director & Creative Direction','Creative Development & Storyboard Artist','Screenwriter & Script Development Specialist','Production Project Manager'];
const models=['Jasa Produksi','Kolaborasi Produksi & Komersialisasi','Pengembangan & Lisensi IP','Integrasi Brand'];
const schema={};function spec(key,fields,cols,initial=[]){schema[key]={fields,cols,initial}}
const choice=(label,values)=>[label,values],group=(...labels)=>labels.map(l=>[l,'text']),num=l=>[l,'number'],day=l=>[l,'date'],file=l=>[l,'file'],memo=l=>[l,'textarea'],ref=(l,key)=>[l,'@'+key],multiRef=(l,key)=>[l,'@'+key+'[]'];
spec('Direktori',[...group('Nama','Kontak utama','Email / telepon'),choice('Peran',['Client','Partner','Vendor','Pihak ketiga']),...group('Badan hukum','Brand','Pembayar','Reviewer kreatif','PIC pengadaan','PIC invoice','Alamat','NPWP','Bahasa','PIC Skydio','Layanan','Kapasitas','Tarif & mata uang','Termin','Batas revisi','Lisensi & NDA'),file('Kontrak / bukti verifikasi')],['Nama','Peran','Kontak utama','PIC Skydio']);
spec('Proyek',[...group('Nama'),ref('Klien','Direktori'),choice('Model bisnis',models),choice('Kategori film',['AI Film Production','Animation & Motion Graphics','Enterprise Solutions','Commercial & Marketing Content','AI Content Creation']),['Jenis film','film'],choice('Format',formats),num('Target unit'),num('Menit per unit'),num('Nilai kontrak'),day('Mulai'),day('Tenggat'),ref('PIC','Personel'),memo('Brief'),choice('Status',['Draft','Aktif','Terhambat','Diserahkan','Ditutup'])],['Nama','Klien','Format','PIC','Tenggat','Status']);
spec('Penugasan',[ref('Anggota','Personel'),choice('Peran proyek',jobs),day('Mulai'),day('Selesai'),num('Alokasi jam / minggu')],['Anggota','Peran proyek','Mulai','Selesai','Alokasi jam / minggu']);
spec('Episode',[...group('Episode','Judul'),memo('Premis / logline'),memo('Sinopsis'),
  multiRef('Asset Character Sheet','Asset'),multiRef('Asset Wardrobe','Asset'),multiRef('Asset Environment','Asset'),multiRef('Asset Prop & Vehicle','Asset'),multiRef('Moodboard','Asset'),
  multiRef('Storyboard','Asset'),multiRef('OpenPose','Asset'),multiRef('Voice Over','Asset'),multiRef('Sound effect','Asset'),multiRef('Original Score','Asset'),
  ref('PIC','Personel'),day('Mulai'),day('Target finished')],
  ['Episode','Judul','PIC','Target finished']);
spec('Scene',[...group('Kode scene'),ref('Episode','Episode'),ref('Plot','Storyline'),num('Urutan'),...group('Judul scene','Timecode'),memo('Scenario'),memo('Prompt'),multiRef('Aset referensi','Asset'),file('Video')],['Kode scene','Episode','Plot','Judul scene','Scenario']);
spec('Storyline',[...group('Kode plot'),ref('Episode','Episode'),choice('Act',['ACT 1','ACT 2','ACT 3','ACT 4','ACT 5']),ref('PIC','Personel'),ref('Scene','Scene'),memo('Plot'),memo('Prompt'),ref('Versi aset','Asset'),num('Durasi detik')],['Kode plot','Episode','Act','PIC','Plot','Prompt']);
spec('Asset',[...group('Nama aset'),choice('Kategori',Object.keys(assetTypes)),['Subkategori','subasset'],num('Versi'),choice('Wajib',['Ya','Tidak']),choice('Asset lock',['Dibutuhkan','Draft','Menunggu persetujuan','Approved','Revisi','Ditolak']),file('Media'),file('Sampul'),memo('Catatan'),memo('Transkrip')],['Nama aset','Subkategori','Versi','Asset lock']);
spec('Video Generated',[...group('Nama klip'),ref('Plot sumber','Storyline'),num('Versi'),memo('Snapshot prompt'),file('Video'),choice('QC',['Menunggu','Approved','Revisi','Reject']),...group('Kategori isu','Timecode'),memo('Alasan review'),ref('Reviewer','Personel')],['Nama klip','Plot sumber','Versi','QC']);
spec('1 Minuted Final',[...group('Judul potongan'),ref('Episode','Episode'),ref('Versi klip sumber','Video Generated'),num('Urutan'),num('Versi'),num('Durasi aktual (detik)'),choice('Rasio',formats),file('Ekspor'),choice('QC',['Menunggu','Approved','Revisi']),memo('Catatan reviewer')],['Judul potongan','Episode','Versi','Durasi aktual (detik)','QC']);
spec('Progress & QC',[...group('Target minggu'),day('Awal minggu'),choice('Format',formats),num('Target menit'),num('Target unit')],['Target minggu','Awal minggu','Format','Target menit','Target unit']);
spec('Timeline',[...group('Milestone','Dependensi','PIC'),day('Baseline'),day('Mulai'),day('Tenggat'),choice('Status',['Terjadwal','Berjalan','Selesai','Terhambat'])],['Milestone','Dependensi','PIC','Baseline','Tenggat','Status']);
spec('Dokumen',[...group('Nama dokumen'),choice('Jenis',['Brief','Kontrak','SOW','NDA','BAST','Lainnya']),num('Versi'),file('Dokumen'),memo('Catatan')],['Nama dokumen','Jenis','Versi','Dokumen']);
spec('Serah terima',[...group('Nomor BAST','Deliverable'),day('Tanggal kirim'),day('TTD Skydio'),day('TTD klien'),file('Bukti'),memo('Master, promo, stems, SDH, artwork dan metadata')],['Nomor BAST','Deliverable','TTD Skydio','TTD klien']);
spec('Keyframe',[...group('Nama keyframe'),ref('Plot sumber','Storyline'),num('Percobaan'),choice('QC',['Menunggu','Approved','Revisi']),file('Gambar'),memo('Prompt snapshot'),memo('Alasan retry')],['Nama keyframe','Plot sumber','Percobaan','QC']);
export {schema,filmServices,assetTypes,jobs};
const mapping={
  Proyek:{Nama:'name',Klien:'clientId','Kategori film':'filmCategory','Jenis film':'service','Nilai kontrak':'value',Mulai:'start',Tenggat:'end'},
  Direktori:{Nama:'name'}, Episode:{Episode:'title',PIC:'pic',Mulai:'start','Target finished':'due'},
  'Progress & QC':{Format:'format','Awal minggu':'week','Target menit':'minutes','Target unit':'units'},
  Dokumen:{'Nama dokumen':'name'}
};
const checks=['ratio','loudness','subtitles','thumbnail'];
export function translate(kind,record,toStorage=false){
  const next={...record};
  for(const [label,key] of Object.entries(mapping[kind]||{})){
    const source=toStorage?label:key;
    if(!(source in record))continue;
    let v=record[source];
    if(key==='format')v=toStorage?(v===formats[1]?'vertical':'series'):(v==='vertical'?formats[1]:formats[0]);
    if(checks.includes(key))v=toStorage?v==='Lolos':v?'Lolos':'Belum diperiksa';
    next[toStorage?key:label]=v;
    if(toStorage)delete next[label];
  }
  return next;
}
export function collection(studio,production,projectId,kind){
  if(kind==='Proyek')return studio.clientProjects??=[];
  if(kind==='Direktori')return studio.clients??=[];
  if(kind==='Dokumen')return studio.clientProjects.find(p=>p.id===projectId).documents??=[];
  const scopes=production.clientProduction??={};
  const scope=scopes[projectId]??={units:[],plans:[],compute:[],issues:[]};
  if(kind==='Episode')return scope.units??=[];
  if(kind==='Progress & QC')return scope.plans??=[];
  const registers=scope.registers??={};
  return registers[kind]??=[];
}

spec('Persetujuan',[...group('Pengajuan'),choice('Jenis',['Anggaran','Perubahan lingkup','Jadwal','Penutupan']),ref('Pengaju','Personel'),day('Tenggat'),num('Versi'),memo('Dampak'),choice('Status',['Diajukan','Disetujui','Dikembalikan']),memo('Alasan keputusan')],['Pengajuan','Jenis','Tenggat','Versi','Status']);
spec('Korespondensi',[...group('Subjek'),ref('Revisi BOQ','BOQ'),...group('Mailbox','Kepada','CC'),memo('Pesan'),file('Lampiran eksternal'),choice('Status',['Draft','Terkirim (simulasi)','Balasan','Gagal']),day('Follow-up')],['Subjek','Revisi BOQ','Kepada','Status','Follow-up']);
spec('Agreement & PO',[...group('Nomor PO'),ref('BOQ disetujui','BOQ'),num('Nilai final'),...group('Paket produksi','Pemicu termin'),file('Agreement / PO'),memo('Perubahan lingkup')],['Nomor PO','BOQ disetujui','Nilai final','Pemicu termin']);
spec('Anggaran',[...group('Pos biaya','Kategori'),num('Versi baseline'),num('Jumlah unit'),num('Tarif'),num('Estimasi sisa'),memo('Dasar asumsi'),choice('Status',['Draft','Diajukan','Disetujui'])],['Pos biaya','Kategori','Versi baseline','Jumlah unit','Tarif','Status']);
spec('Komitmen',[...group('Nomor komitmen'),ref('Vendor','Direktori'),num('Nilai komitmen'),day('Tanggal'),memo('Lingkup')],['Nomor komitmen','Vendor','Nilai komitmen','Tanggal']);
spec('Biaya aktual',[...group('Nomor bukti','Kategori'),ref('Komitmen terkait','Komitmen'),num('Biaya dibukukan'),num('Kas dibayar'),day('Tanggal'),file('Bukti transaksi'),memo('Metode dan bobot alokasi')],['Nomor bukti','Kategori','Komitmen terkait','Biaya dibukukan','Kas dibayar']);
spec('Pembayaran',[...group('Referensi pembayaran'),ref('Invoice','Invoice'),num('Kas diterima'),num('Potongan aktual'),day('Tanggal'),file('Bukti')],['Referensi pembayaran','Invoice','Kas diterima','Potongan aktual','Tanggal']);
spec('Pendanaan',[...group('Referensi'),ref('Partner','Direktori'),choice('Jenis',['Modal masuk','Pengembalian pokok','Benefit partner']),num('Nilai'),day('Jadwal'),memo('Urutan pengembalian')],['Referensi','Partner','Jenis','Nilai','Jadwal']);
spec('Izin publikasi',[...group('Karya'),ref('Final','1 Minuted Final'),...group('Kanal'),day('Berlaku mulai'),day('Berakhir'),file('Bukti izin'),choice('Status',['Draft','Disetujui','Dicabut'])],['Karya','Kanal','Berakhir','Status']);
spec('Kuota & GPU',[...group('Provider / alat','Periode','Satuan'),num('Kuota'),num('Pemakaian'),num('Tarif snapshot'),memo('Alokasi biaya')],['Provider / alat','Periode','Kuota','Pemakaian','Tarif snapshot']);
spec('Antrean render',[...group('Pekerjaan'),ref('Shot','Storyline'),ref('Provider','Kuota & GPU'),num('Percobaan'),day('Mulai'),choice('Status',['Antrean','Berjalan','Gagal','Selesai']),memo('Log')],['Pekerjaan','Shot','Provider','Percobaan','Status']);
