import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import * as api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { useAsync } from '../../hooks/useAsync';
import { MonthBar, SheetTable, holidaySet, monthTitle, thisMonth } from '../../components/attendance/AttendanceSheet';
import StaffOnly from './StaffOnly';
import ExportMenu from '../../components/ui/ExportMenu';
import { exportTable } from '../../utils/export';

const ROW_LABELS = [
  { text: 'Bio In', className: 'text-brand-700' },
  { text: 'Entry In', className: 'text-ink-900' },
  { text: 'Entry Out', className: 'text-ink-900' },
  { text: 'Bio Out', className: 'text-brand-700' },
];
const hm = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const dur = (mins) => `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;

/**
 * Attendance › Staff › Time Sheet: for each employee and day, the start time of the first daily entry
 * (morning) and the end time of the last entry of that day, from the daily entries, and next to it the biometric
 * punch Time In / Time Out (or H / C) from the uploaded file. View and print.
 */
export default function TimeSheet() {
  return (
    <StaffOnly title="Time Sheet">
      <TimeSheetPage />
    </StaffOnly>
  );
}

function TimeSheetPage() {
  const [month, setMonth] = useState(thisMonth());
  const [role, setRole] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.getTimeSheet(month), [month]);
  const employees = useMemo(() => (data?.employees || []).filter((p) => !role || p.role === role), [data, role]);
  const holidayDays = useMemo(() => holidaySet(data?.holidays), [data]);
  const byCode = useMemo(() => Object.fromEntries((data?.employees || []).map((p) => [p.code, p.days])), [data]);
  const totals = (code) => {
    const days = Object.values(byCode[code] || {});
    const worked = days.filter((d) => d.start && d.end);
    const punched = days.filter((d) => d.punchIn && d.punchOut);
    return [
      worked.length,
      dur(worked.reduce((t, d) => t + hm(d.end) - hm(d.start), 0)),
      dur(punched.reduce((t, d) => t + hm(d.punchOut) - hm(d.punchIn), 0)),
    ];
  };

  // One line per employee and day: Bio In, Entry Start, Entry End, Bio Out (or the H / C / A / O letter).
  const exportFile = (fmt) => {
    const lines = employees.flatMap((p) => Object.entries(p.days).sort((a, b) => Number(a[0]) - Number(b[0])).map(([d, t]) => ({ p, d, t })));
    return exportTable(fmt, `time-sheet-${month}`, [
      { header: 'Employee', value: (x) => x.p.name },
      { header: 'Role', value: (x) => x.p.role || '' },
      { header: 'Date', value: (x) => `${String(x.d).padStart(2, '0')}/${month.slice(5)}/${month.slice(0, 4)}` },
      { header: 'Bio In', value: (x) => x.t.mark || x.t.punchIn || '' },
      { header: 'Entry In', value: (x) => x.t.start || '' },
      { header: 'Entry Out', value: (x) => x.t.end || '' },
      { header: 'Bio Out', value: (x) => x.t.mark || x.t.punchOut || '' },
    ], lines, `Staff time sheet ${month}`);
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Time Sheet"
          breadcrumb={[{ label: 'Attendance' }, { label: 'Staff' }, { label: 'Time Sheet' }]}
          description="From the daily entries: the start time of the first entry of the day and the end time of the last entry of that day."
        />
      </div>
      <MonthBar month={month} setMonth={setMonth}>
        <Select label="Roles" className="w-56" sort={false} placeholder="All roles" options={data?.roles || []} value={role} onChange={(e) => setRole(e.target.value)} />
        <div className="ml-auto flex gap-2">
          <ExportMenu onExport={exportFile} disabled={!employees.length} />
          <Button icon={Printer} disabled={!employees.length} onClick={() => window.print()}>Print</Button>
        </div>
      </MonthBar>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading || !data ? (
        <p className="text-sm text-ink-500">Loading…</p>
      ) : !employees.length ? (
        <EmptyState title="No entries" message={`No daily entries for ${monthTitle(month).toLowerCase()}.`} />
      ) : (
        <div className="report rounded-xl border border-ink-200 bg-white p-4 print-full">
          <h2 className="mb-1 text-[15px] font-bold tracking-wide text-ink-900">STAFF TIME SHEET - {monthTitle(month)}</h2>
          <p className="mb-2 text-[11px] text-ink-600">
            Each day, top to bottom: <span className="font-semibold text-brand-700">Bio In</span> (biometric time in),{' '}
            <span className="font-semibold text-ink-900">Entry In</span> (first entry start by the faculty),{' '}
            <span className="font-semibold text-ink-900">Entry Out</span> (last entry end by the faculty),{' '}
            <span className="font-semibold text-brand-700">Bio Out</span> (biometric time out). 24-hour times. A letter from the biometric file (A, O, H, C, E, #) shows in the Bio In and Bio Out lines. Green H = holiday.
          </p>
          <SheetTable
            month={month}
            days={data.days}
            rowLabels={ROW_LABELS}
            employees={employees}
            holidayDays={holidayDays}
            cell={(code, d) => {
              const t = byCode[code]?.[String(d)];
              if (!t && holidayDays.has(d)) return <span className="flex min-h-[76px] items-center justify-center font-bold text-success-700" title={data.holidays[String(d)]}>H</span>;
              if (!t) return null;
              const bio = (v) => (t.mark ? <b>{t.mark}</b> : v || '–');
              return (
                <span className="flex min-h-[76px] min-w-[42px] flex-col justify-center gap-0.5 px-1 py-1 leading-tight tabular-nums whitespace-nowrap">
                  <span className="text-brand-700" title="Bio In">{bio(t.punchIn)}</span>
                  <span className="text-ink-900" title={`Entry In (${t.entries} entr${t.entries === 1 ? 'y' : 'ies'})`}>{t.start || '–'}</span>
                  <span className="text-ink-900" title="Entry Out">{t.end || '–'}</span>
                  <span className="text-brand-700" title="Bio Out">{bio(t.punchOut)}</span>
                </span>
              );
            }}
            totals={{ head: ['Days', 'Entry hrs', 'Punch hrs'], row: totals }}
          />
        </div>
      )}
    </>
  );
}
