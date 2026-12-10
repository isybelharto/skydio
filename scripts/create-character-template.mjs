import ExcelJS from "exceljs";

const workbook = new ExcelJS.Workbook();
workbook.creator = "Skydio ERP";
workbook.subject = "Template impor bulk karakter";
workbook.title = "Template Bulk Character";

const sheet = workbook.addWorksheet("Characters", { views: [{ state: "frozen", ySplit: 1 }] });
sheet.columns = [
  { header: "Nama Character", key: "name", width: 28 },
  { header: "Profile Character", key: "profile", width: 42 },
  { header: "Prompt Character", key: "prompt", width: 52 },
  { header: "Profile Picture filename (optional)", key: "picture", width: 38 },
  { header: "Character Sheet filename (required)", key: "sheet", width: 38 },
  { header: "Voice Over asset names (separate with ;)", key: "voice", width: 48 },
];
sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF294F80" } };
sheet.autoFilter = { from: "A1", to: "F1" };
sheet.addRow({ name: "", profile: "", prompt: "", picture: "", sheet: "", voice: "" });

const guide = workbook.addWorksheet("Petunjuk");
guide.columns = [{ width: 32 }, { width: 100 }];
guide.addRows([
  ["Petunjuk impor karakter"],
  ["1", "Isi satu karakter per baris pada sheet Characters."],
  ["2", "Nama Character wajib diisi. Character Sheet filename wajib menunjuk ke berkas yang dipilih saat impor."],
  ["3", "Profile Picture filename bersifat opsional. Pilih gambar dan Character Sheet sekaligus pada dialog impor."],
  ["4", "Nama file harus sama persis dengan nama berkas yang dipilih, termasuk ekstensi."],
  ["5", "Untuk Voice Over, isi nama aset Voice Over dari proyek ini. Pisahkan beberapa nama dengan titik koma (;)."],
  ["6", "Simpan workbook sebagai .xlsx sebelum mengunggah."],
  ["7", "Maksimal 200 karakter dalam satu kali impor."],
]);
guide.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
guide.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF294F80" } };

await workbook.xlsx.writeFile("public/templates/skydio-character-template.xlsx");
