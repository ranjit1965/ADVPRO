import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import * as api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import ExportMenu from '../../components/ui/ExportMenu';
import Select from '../../components/ui/Select';
import ErrorState from '../../components/ui/ErrorState';
import { useAsync } from '../../hooks/useAsync';
import { cn } from '../../utils/cn';
import { CODE_TONE, Legend, MonthBar, SheetTable, effectiveMark, holidaySet, monthTitle, thisMonth } from '../../components/attendance/AttendanceSheet';
import StaffOnly from './StaffOnly';

/** Attendance › Staff › Print: the saved sheet, the same look as the entry sheet, with a count of each code. */
export default function AttendancePrint() {
  return (
    <StaffOnly title="Daily Entry Submission Print">
      <PrintPage />
    </StaffOnly>
  );
}

function PrintPage() {
  const [month, setMonth] = useState(thisMonth());
  const { data, loading, error, reload } = useAsync(() => api.getStaffAttendance(month), [month]);
  const [role, setRole] = useState('');
  const employees = useMemo(() => (data?.employees || []).filter((p) => !role || p.role === role), [data, role]);
  const days = Array.from({ length: data?.days || 0 }, (_, i) => i + 1);
  const count = (code, mark) => days.filter((d) => effectiveMark(data.marks, data.auto, code, d) === mark).length;
  const shown = (data?.codes || []).filter((c) => ['S', '#', 'P', 'X', 'H', 'C', 'E', 'A', 'O', 'W'].includes(c.code));

  const legend = () => (data?.codes || []).map((c) => `${c.code} - ${c.label || c.name || ''}`.trim()).join('   ');
  const build = () => {
    const head = ['Employee name', ...days.map((d) => String(d)), ...shown.map((c) => c.code)];
    const body = employees.map((p) => [
      p.name,
      ...days.map((d) => effectiveMark(data.marks, data.auto, p.code, d)),
      ...shown.map((c) => count(p.code, c.code)),
    ]);
    return { head, body };
  };
  const exportSheet = async (fmt) => {
    const { head, body } = build();
    const title = `DAILY ENTRY SUBMISSION REPORT STATUS - ${monthTitle(month)}`;
    const base = `daily-entry-submission-${month}`;
    const save = (blob, name) => { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); };
    if (fmt === 'pdf') {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const margin = 20;
      const pageW = doc.internal.pageSize.getWidth();
      const nameW = 110;
      const colW = (pageW - margin * 2 - nameW) / (head.length - 1); // every day / total column shares the rest: one page wide
      const columnStyles = { 0: { cellWidth: nameW, halign: 'left' } };
      head.forEach((_, i) => { if (i) columnStyles[i] = { cellWidth: colW, halign: 'center' }; });
      doc.setFontSize(12);
      doc.text(title, margin, 24);
      autoTable(doc, {
        startY: 34,
        head: [head],
        body,
        theme: 'grid',
        tableWidth: pageW - margin * 2,
        styles: { fontSize: 6, cellPadding: 2, overflow: 'hidden', lineWidth: 0.3 },
        headStyles: { fillColor: [223, 233, 248], textColor: 20, fontStyle: 'bold' },
        columnStyles,
        margin: { left: margin, right: margin, bottom: 28 },
        didDrawPage: () => {
          doc.setFontSize(8);
          doc.text(legend().slice(0, 260), margin, doc.internal.pageSize.getHeight() - 14);
        },
      });
      const total = doc.getNumberOfPages();
      for (let i = 1; i <= total; i += 1) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${total}`, pageW - margin, doc.internal.pageSize.getHeight() - 14, { align: 'right' });
      }
      doc.save(`${base}.pdf`);
      return;
    }
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Daily Entry Submission');
    ws.addRow([title]).font = { bold: true, size: 13 };
    ws.addRow([legend()]).font = { size: 9 };
    const hr = ws.addRow(head);
    hr.font = { bold: true };
    hr.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDFE9F8' } }; c.alignment = { horizontal: 'center' }; });
    body.forEach((r) => ws.addRow(r));
    ws.getColumn(1).width = 26;
    for (let i = 2; i <= head.length; i += 1) ws.getColumn(i).width = 4.5;
    ws.eachRow((row, n) => { if (n > 2) row.eachCell((c, i) => { c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }; if (i > 1) c.alignment = { horizontal: 'center' }; }); });
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }];
    // one page wide, as many pages down as needed, landscape A4, title row repeated, "Page 1 of 2" footer
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:3', margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 } };
    ws.headerFooter.oddFooter = '&RPage &P of &N';
    const buf = await wb.xlsx.writeBuffer();
    save(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}.xlsx`);
  };

  return (
    <>
      <div className="no-print">
        <PageHeader title="Daily Entry Submission Print" breadcrumb={[{ label: 'Attendance' }, { label: 'Staff' }, { label: 'Print' }]} description="Choose the month and roles, then click Print, Excel or PDF. The sheet prints in landscape." />
      </div>
      <MonthBar month={month} setMonth={setMonth}>
        <Select label="Roles" className="w-56" sort={false} placeholder="All roles" options={data?.roles || []} value={role} onChange={(e) => setRole(e.target.value)} />
        <div className="ml-auto flex flex-wrap gap-2">
          <ExportMenu disabled={!data} onExport={exportSheet} />
          <Button icon={Printer} disabled={!data} onClick={() => window.print()}>Print</Button>
        </div>
      </MonthBar>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading || !data ? (
        <p className="text-sm text-ink-500">Loading…</p>
      ) : (
        <div className="report rounded-xl border border-ink-200 bg-white p-4 print-full">
          <h2 className="mb-1 text-[15px] font-bold tracking-wide text-ink-900">DAILY ENTRY SUBMISSION REPORT STATUS - {monthTitle(month)}</h2>
          <div className="mb-2"><Legend codes={data.codes} /></div>
          <SheetTable
            month={month}
            days={data.days}
            employees={employees}
            codes={data.codes}
            holidayDays={holidaySet(data.holidays)}
            cell={(code, d) => {
              const v = effectiveMark(data.marks, data.auto, code, d);
              return <span className={cn('block py-1 font-bold', CODE_TONE[v])}>{v}</span>;
            }}
            totals={{ head: shown.map((c) => c.code), row: (code) => shown.map((c) => count(code, c.code)) }}
          />
        </div>
      )}
    </>
  );
}
