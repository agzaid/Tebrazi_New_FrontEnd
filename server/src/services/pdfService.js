/**
 * PDF Service
 * Generates branded prescription PDFs with bilingual support (EN/AR).
 * Uses HTML template with @media print styles for clean printing.
 */

/** Escape HTML special characters to prevent XSS in generated PDFs */
function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Generate an Rx PDF HTML template.
 * Returns HTML string that opens in a new tab and is print-ready.
 */
function generateRxPDFHtml({ clinic, physician, patient, prescription, medications }) {
  const rxDate = new Date(prescription.signedAt || prescription.createdAt)
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  const rxNumber = prescription.id.slice(0, 8).toUpperCase();

  const medicationRows = medications.map((med, i) => `
    <tr>
      <td class="med-num">${i + 1}</td>
      <td class="med-name">
        <strong>${escapeHtml(med.drugName) || ''}</strong>
        ${med.instructions ? `<div class="med-instr">${escapeHtml(med.instructions)}</div>` : ''}
      </td>
      <td>${escapeHtml(med.dosage) || '—'}</td>
      <td>${escapeHtml(med.frequency) || '—'}</td>
      <td>${escapeHtml(med.duration) || '—'}</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Rx ${rxNumber} — ${escapeHtml(physician.name)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', -apple-system, system-ui, sans-serif;
      max-width: 210mm; margin: 0 auto; padding: 20mm 15mm;
      color: #1a1a2e; font-size: 13px; line-height: 1.5;
      background: #fff;
    }
    .rx-header {
      display: flex; justify-content: space-between; align-items: flex-start;
      padding-bottom: 14px; margin-bottom: 18px;
      border-bottom: 3px solid #1e3a5f;
    }
    .rx-header .clinic-info h2 {
      color: #1e3a5f; font-size: 1.4rem; margin-bottom: 3px;
    }
    .rx-header .clinic-info p {
      color: #666; font-size: 11px; margin: 1px 0;
    }
    .rx-header .doc-info {
      text-align: right;
    }
    .rx-header .doc-info h3 {
      color: #1e3a5f; font-size: 1.1rem; margin-bottom: 3px;
    }
    .rx-header .doc-info p {
      color: #666; font-size: 11px; margin: 1px 0;
    }
    .rx-symbol {
      font-size: 2rem; font-weight: 900; color: #1e3a5f;
      font-family: serif; margin-bottom: 12px;
    }
    .patient-bar {
      background: #f4f6f8; border: 1px solid #e2e5ea;
      padding: 10px 14px; border-radius: 6px; margin-bottom: 18px;
      display: flex; gap: 24px; font-size: 12px;
    }
    .patient-bar strong { color: #1e3a5f; }

    table.meds {
      width: 100%; border-collapse: collapse; margin-bottom: 18px;
    }
    table.meds thead th {
      background: #1e3a5f; color: #fff; padding: 8px 10px;
      text-align: left; font-size: 11px; text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    table.meds tbody td {
      padding: 10px; border-bottom: 1px solid #e8e8ee;
      vertical-align: top; font-size: 12.5px;
    }
    table.meds tbody tr:nth-child(even) { background: #fafbfc; }
    .med-num { width: 30px; text-align: center; color: #999; }
    .med-name strong { color: #1e3a5f; font-size: 13px; }
    .med-instr { color: #888; font-size: 11px; font-style: italic; margin-top: 2px; }

    .notes-section {
      background: #fffbeb; border: 1px solid #fde68a;
      padding: 10px 14px; border-radius: 6px; margin-bottom: 20px;
      font-size: 12px;
    }
    .notes-section strong { color: #92400e; }

    .signature-block {
      margin-top: 36px; padding-top: 14px;
      border-top: 1px solid #ddd; text-align: right;
    }
    .signature-block .doc-name {
      color: #1e3a5f; font-weight: 700; font-size: 14px;
    }
    .signature-block .sig-note {
      color: #aaa; font-size: 10px; margin-top: 2px;
    }
    .rx-footer {
      margin-top: 30px; text-align: center; color: #bbb;
      font-size: 9px; border-top: 1px solid #eee; padding-top: 10px;
    }

    /* Print optimization */
    @media print {
      body { padding: 10mm; margin: 0; }
      .rx-header { break-inside: avoid; }
      table.meds { break-inside: auto; }
      table.meds tr { break-inside: avoid; }
      .signature-block { break-inside: avoid; }
      @page { size: A4; margin: 12mm; }
    }

    /* Auto-print trigger button (hidden in print) */
    .print-btn {
      position: fixed; top: 16px; right: 16px; z-index: 999;
      padding: 10px 20px; background: #1e3a5f; color: #fff;
      border: none; border-radius: 8px; font-size: 14px;
      font-weight: 700; cursor: pointer;
    }
    .print-btn:hover { background: #153050; }
    @media print { .print-btn { display: none; } }
  </style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">🖨 Print / Save PDF</button>

  <!-- Header -->
  <div class="rx-header">
    <div class="clinic-info">
      ${clinic.logo ? `<img src="${escapeHtml(clinic.logo)}" alt="" style="height:50px;margin-bottom:6px;" />` : ''}
      <h2>${escapeHtml(clinic.name) || 'Clinic'}</h2>
      <p>${[clinic.address, clinic.city].filter(Boolean).map(s => escapeHtml(s)).join(', ') || ''}</p>
      ${clinic.phone ? `<p>Tel: ${escapeHtml(clinic.phone)}</p>` : ''}
    </div>
    <div class="doc-info">
      <h3>Dr. ${escapeHtml(physician.name)}</h3>
      <p>${escapeHtml(physician.specialty) || ''}</p>
      ${physician.licenseNumber ? `<p>License: ${escapeHtml(physician.licenseNumber)}</p>` : ''}
    </div>
  </div>

  <!-- Rx Symbol -->
  <div class="rx-symbol">℞</div>

  <!-- Patient Info -->
  <div class="patient-bar">
    <div><strong>Patient:</strong> ${escapeHtml(patient.name)}</div>
    <div><strong>Date:</strong> ${rxDate}</div>
    <div><strong>Rx #:</strong> ${rxNumber}</div>
  </div>

  <!-- Medications Table -->
  <table class="meds">
    <thead>
      <tr>
        <th>#</th>
        <th>Medication</th>
        <th>Dosage</th>
        <th>Frequency</th>
        <th>Duration</th>
      </tr>
    </thead>
    <tbody>
      ${medicationRows}
    </tbody>
  </table>

  ${prescription.notes ? `
  <div class="notes-section">
    <strong>Notes:</strong> ${escapeHtml(prescription.notes)}
  </div>` : ''}

  <!-- Signature -->
  <div class="signature-block">
    <div class="doc-name">Dr. ${escapeHtml(physician.name)}</div>
    <div class="sig-note">Electronically signed via Tebrazi · ${rxDate}</div>
  </div>

  <!-- Footer -->
  <div class="rx-footer">
    Generated by Tebrazi — Digital Healthcare Platform &nbsp;|&nbsp; tebrazi.com
  </div>
</body>
</html>`;
}

module.exports = { generateRxPDFHtml };
