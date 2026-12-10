export const modules = {
  operations: { label: 'Operasional', kinds: ['Keputusan','Risiko'], statuses: ['Terbuka','Berjalan','Selesai'] },
  project: { label: 'Project' },
  finance: { label: 'Finance', kinds: ['Invoice','Anggaran','Biaya'], statuses: ['Draft','Terbit','Dibatalkan'] },
  hr: { label: 'HR' },
  marketing: { label: 'Marketing', kinds: ['Prospek','Kampanye'], statuses: ['Baru','Dihubungi','Berkualifikasi','Ditutup'] },
  sales: { label: 'Sales', kinds: ['Peluang','RFQ','BOQ'], statuses: ['Draft','Diajukan','Disetujui','Dikirim','Menang','Kalah'] },
  technology: { label: 'Teknologi', kinds: ['Kuota','Antrean render'], statuses: ['Antrean','Aktif','Terhambat','Selesai'] },
  website: { label: 'Website' }
};
export const dateToday = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
export const rupiah = value => 'Rp' + Number(value || 0).toLocaleString('id-ID');
export function balance(row) { return Number(row.amount) - Number(row.paid); }
export function invoiceState(row) {
  if (row.status !== 'Terbit') return row.status;
  if (!balance(row)) return 'Lunas';
  return row.due_date && row.due_date < dateToday() ? 'Lewat tempo' : 'Terbuka';
}
