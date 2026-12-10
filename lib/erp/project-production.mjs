export const formats = [
  { id: "series", name: "Series", ratio: "16:9" },
  { id: "vertical", name: "Drama Vertikal", ratio: "9:16" }
];
export const stages = [
  "Script & Shotlist", "Asset & Keyframe", "Image-to-Video (I2V) Generation",
  "Audio / Voice / Lip-Sync", "Upscale, Compositing & Editing", "QC & Final Export"
];

const amount = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
export const isProductionDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const formatId = value => formats.find(({ id, ratio }) => value === id || value?.endsWith?.(ratio))?.id;

export function weekStart(day) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

export function productionMetrics(project, scope = {}, people = []) {
  const names = new Map(people.map(person => [person.id, person.name]));
  const units = (scope.units || []).map(unit => ({
    id: unit.id, title: unit.title || unit.Episode || unit.Judul,
    format: formatId(unit.format || unit.Format) ?? formatId(project.Format || project.format),
    stage: unit.stage === "I2V Generation" || unit.Tahap === "I2V Generation" ? stages[2] : unit.stage || unit.Tahap,
    status: unit.status || unit.Status, due: unit.due || unit.Tenggat,
    pic: names.get(unit.pic || unit.PIC) || unit.pic || unit.PIC,
    lockDate: unit.lockDate || unit["Tanggal QC akhir"], runtime: amount(unit.runtime ?? unit["Durasi lolos QC"])
  }));
  const completed = units.filter(unit => isProductionDate(unit.lockDate) && unit.runtime > 0);
  const completeIds = new Set(completed.map(unit => unit.id));
  const open = (scope.issues || []).filter(issue => issue.status !== "Selesai");
  const attention = units.flatMap(unit => {
    const issues = open.filter(issue => issue.unit === unit.id);
    const blocked = !completeIds.has(unit.id) && ["Terhambat", "Reject"].includes(unit.status);
    return blocked || issues.length ? [{...unit, reasons: issues.map(issue => issue.problem).filter(Boolean)}] : [];
  });
  const targetFormat = formatId(project.Format || project.format);
  const tracks = formats.map(format => {
    const targetUnits = targetFormat === format.id ? amount(project["Target unit"]) : 0;
    const passed = completed.filter(unit => unit.format === format.id);
    return {...format, targetUnits, targetMinutes:targetUnits * amount(project["Menit per unit"]),
      minutes:passed.reduce((sum,unit) => sum + unit.runtime,0), units:passed.length};
  });
  const plans = (scope.plans || []).flatMap(plan => {
    const format = formatId(plan.format || plan.Format);
    const day = plan.week || plan["Awal minggu"];
    return format && isProductionDate(day) ? [{format, week:weekStart(day),
      minutes:amount(plan.minutes ?? plan["Target menit"]), units:amount(plan.units ?? plan["Target unit"])}] : [];
  });
  return {
    tracks, attention, openIssues:open.length, plans,
    completed:completed.map(({format,lockDate,runtime})=>({format,week:weekStart(lockDate),runtime})),
    pipeline:units.filter(unit => !completeIds.has(unit.id)).map(({format,stage,status})=>({format,stage,status}))
  };
}

export function burnUp(plans, completed, format, measure) {
  const weeks = new Map();
  const add = (record, column, value) => {
    if (format && record.format !== format) return;
    const point = weeks.get(record.week) || {week:record.week,target:0,actual:0};
    point[column] += value;
    weeks.set(record.week,point);
  };
  for (const plan of plans) add(plan,"target",plan[measure]);
  for (const result of completed) add(result,"actual",measure === "minutes" ? result.runtime : 1);
  let target = 0, actual = 0;
  return [...weeks.values()].sort((a,b)=>a.week.localeCompare(b.week)).map(point=>({
    week:point.week,target:target+=point.target,actual:actual+=point.actual
  }));
}
