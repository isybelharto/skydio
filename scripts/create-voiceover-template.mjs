import ExcelJS from "exceljs";

const workbook = new ExcelJS.Workbook();
workbook.creator = "Skydio ERP";
workbook.subject = "Template impor Voice Over per Character";
workbook.title = "Template Bulk Voice Over";

const sheet = workbook.addWorksheet("Voice Overs", { views: [{ state: "frozen", ySplit: 1 }] });
sheet.columns = [
  { header: "Nama Character", key: "character", width: 36 },
  { header: "Voice Over filename (required)", key: "file", width: 52 },
];
sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF294F80" } };
sheet.autoFilter = { from: "A1", to: "B1" };
sheet.addRow({ character: "", file: "" });

const guide = workbook.addWorksheet("Petunjuk");
guide.columns = [{ width: 18 }, { width: 108 }];
guide.addRows([
  ["Petunjuk"],
  ["1", "Isi satu file Voice Over per baris."],
  ["2", "Nama Character harus sama persis dengan Nama Character pada arsip Character Sheet proyek."],
  ["3", "Voice Over filename harus sama persis dengan nama file audio yang dipilih saat impor."],
  ["4", "Pilih workbook .xlsx dan semua file audio pada dialog Tambah Bulk Voice Over."],
  ["5", "Format audio yang diterima: MP3, WAV, AAC, OGG, M4A, dan FLAC."],
  ["6", "Maksimal 200 Voice Over dalam satu kali impor."],
]);
guide.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
guide.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF294F80" } };

await workbook.xlsx.writeFile("public/templates/skydio-voiceover-template.xlsx");
