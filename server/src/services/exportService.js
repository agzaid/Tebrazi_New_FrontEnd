/**
 * Export Service
 * Generates CSV and JSON exports of clinical data.
 * Phase 12 will add full account export. Phase 11 will add anonymized case export.
 */

/**
 * Convert array of objects to CSV string.
 */
function toCSV(data, columns) {
  if (!data.length) return '';
  const header = columns.join(',');
  const rows = data.map(row =>
    columns.map(col => {
      const val = row[col];
      if (val === null || val === undefined) return '';
      const str = String(val).replace(/"/g, '""');
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
    }).join(',')
  );
  return [header, ...rows].join('\n');
}

/**
 * Anonymize patient data for case export.
 * Replaces names with "Patient A", "Patient B", etc.
 */
function anonymizePatientData(records, patientField = 'patientName') {
  const patientMap = {};
  let counter = 0;
  return records.map(r => {
    const name = r[patientField];
    if (name && !patientMap[name]) {
      patientMap[name] = `Patient ${String.fromCharCode(65 + counter++)}`;
    }
    return { ...r, [patientField]: patientMap[name] || 'Anonymous' };
  });
}

module.exports = { toCSV, anonymizePatientData };
