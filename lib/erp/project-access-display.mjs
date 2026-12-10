export const projectAccessRoles={
 member:{label:'Anggota',description:'Akses tugas yang ditugaskan. Pembaruan progres dapat diizinkan.'},
 manager:{label:'Project Manager',description:'Lihat seluruh data proyek. Aktifkan izin edit untuk memperbarui data produksi.'},
 approver:{label:'Approver',description:'Lihat seluruh data dan setujui atau tolak aset. Tanpa upload, tambah, edit, hapus, dan unduh.'},
 viewer:{label:'Viewer',description:'Lihat dan preview seluruh data proyek. Tanpa approval, upload, tambah, edit, hapus, dan unduh.'}
};
export const restrictedProjectRole=role=>['approver','viewer'].includes(role);
export function projectAccessPermission(grant){
 if(grant.project_role==='approver')return 'Lihat & approval';
 if(grant.project_role==='viewer')return 'Lihat saja';
 return grant.can_edit?(grant.project_role==='manager'?'Lihat & edit':'Edit progres'):(grant.project_role==='manager'?'Lihat proyek':'Lihat tugas');
}
export function projectAccessDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '—';
 const date=new Date(value+'T00:00:00+07:00');
 return Number.isNaN(date.valueOf())?'—':new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(date);
}
