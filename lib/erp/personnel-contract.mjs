const isoDate = value => typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function personnelContractDates({ contractStart, contractEnd }) {
  if ((contractStart === undefined || contractStart === "") &&
      (contractEnd === undefined || contractEnd === "")) return {};
  if (!isoDate(contractStart) || !isoDate(contractEnd) || contractEnd < contractStart) return null;
  return { contractStart, contractEnd };
}
