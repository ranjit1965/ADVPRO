/** Downloads rows as a CSV file. columns: [{ header, value(row) }] */
export function downloadCsv(filename, columns, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.header)).join(','), ...rows.map((r) => columns.map((c) => esc(c.value(r))).join(','))];
  const blob = new Blob([`﻿${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** v67: the same table as an Excel (.xlsx) file. */
export async function downloadXlsx(filename, columns, rows, title = 'Report') {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(String(title).slice(0, 30).replace(/[\\/?*[\]:]/g, ' ') || 'Report');
  ws.addRow(columns.map((c) => c.header));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDFE9F8' } };
  rows.forEach((r) => ws.addRow(columns.map((c) => { const v = c.value(r); return v === undefined || v === null ? '' : v; })));
  ws.columns.forEach((col, i) => {
    const longest = Math.max(columns[i].header.length, ...rows.slice(0, 200).map((r) => String(columns[i].value(r) ?? '').length));
    col.width = Math.min(60, Math.max(10, longest + 2));
  });
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(filename, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/** v67: the same table as a PDF file (landscape A4, header on every page). */
export async function downloadPdf(filename, columns, rows, title = 'Report') {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(13);
  doc.text(String(title), 30, 32);
  autoTable(doc, {
    startY: 44,
    head: [columns.map((c) => c.header)],
    body: rows.map((r) => columns.map((c) => { const v = c.value(r); return v === undefined || v === null ? '' : String(v); })),
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [31, 78, 140] },
    margin: { left: 30, right: 30 },
  });
  doc.save(filename);
}

function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** format: 'xlsx' | 'pdf' | 'csv'. filename without extension. */
export async function exportTable(format, name, columns, rows, title) {
  const base = name.replace(/\.(csv|xlsx|pdf)$/i, '');
  if (format === 'pdf') return downloadPdf(`${base}.pdf`, columns, rows, title || base);
  if (format === 'csv') return downloadCsv(`${base}.csv`, columns, rows);
  return downloadXlsx(`${base}.xlsx`, columns, rows, title || base);
}
