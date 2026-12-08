import Papa from 'papaparse';

export function exportCsv(records: Record<string, unknown>[]) {
  const flat = records.map(record => Object.fromEntries(Object.entries(record).map(([key, value]) => [
    key, typeof value === 'object' && value !== null ? JSON.stringify(value) : value,
  ])));
  // Treat exported text as data even when a lead name starts with a formula.
  return '\uFEFF' + Papa.unparse(flat, { delimiter: ';', escapeFormulae: true });
}
