import { ERP_MODULES } from "./routes.mjs";

export const assignableModules = ERP_MODULES.filter(({ id }) => id !== "website");

export const writableMatrixModules = Object.freeze(["dashboard","operations","project","finance","hr","marketing","sales","technology"]);

export function moduleGrantOptions(module) {
  if (module === "dashboard") return { projectRequired:false, canEdit:true };
  if (!assignableModules.some(({ id }) => id === module)) return null;
  return { projectRequired: module === "project", canEdit: module === "project" || module === "hr" };
}

export const rbacRows = [
  ["Project · melihat tugas", "Semua proyek", "Tim proyek yang diberikan", "Tugas sendiri pada proyek yang diberikan", "Ditolak"],
  ["Project · mengubah progres", "Semua proyek", "Tugas tim dengan izin edit", "Tugas sendiri dengan izin edit", "Ditolak"],
  ["Project · membuat proyek dan menugaskan tim", "Diizinkan", "Ditolak", "Ditolak", "Ditolak"],
  ["Human Resources · data personel", "Kelola", "Perlu izin HR terpisah", "Baca atau edit sesuai izin HR", "Ditolak"],
  ...assignableModules.filter(({ id }) => id !== "project" && id !== "hr").map(({ label }) =>
    [label, "Diizinkan", "Perlu izin modul terpisah", "Baca jika diberi izin", "Ditolak"]
  ),
  ["Website · portofolio terbit", "Diizinkan", "Ditolak", "Ditolak", "Diizinkan"],
  ["Administration · akun, peran, dan izin", "Kelola", "Ditolak", "Ditolak", "Ditolak"]
];
