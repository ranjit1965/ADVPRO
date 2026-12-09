// Excel download of the monthly report: one sheet per section of the on-screen report.
import { ACTIVITY_LABEL } from './constants';
import { entrySummary, sessionDetails } from './entry';
import { REPORT_GROUPS, hm, hmm, hours1, signedHm, topicOf } from './monthlyReport';

const NAVY = 'FF0F2A4D';
const HEAD = 'FFDFE9F8';
const FOOT = 'FFEEF3FB';
const head = (row) => {
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: NAVY } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  row.height = 28;
};
const foot = (row) => row.eachCell((c) => {
  c.font = { bold: true, color: { argb: NAVY } };
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FOOT } };
});

function sheet(wb, name, title, note, columns) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3 }] });
  ws.columns = columns.map((c) => ({ key: c.key, width: c.width || 12 }));
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.getCell('A2').value = note;
  ws.getCell('A2').font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
  head(ws.addRow(columns.map((c) => c.header)));
  return ws;
}

export async function downloadMonthlyExcel(report, faculty, courses, biometric, attendance = {}) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Daily Entry Report';
  const { kpi, days, weeks, groups, topics, log } = report;
  const g = (k) => groups.find((x) => x.key === k).minutes;
  // v87: activity types with no entry in the month are left out of the Daily and Weekly sheets
  const cols = REPORT_GROUPS.filter((x) => g(x.key) > 0);
  const shown = cols.length ? cols : REPORT_GROUPS.slice(0, 1);

  // Dashboard
  const d = wb.addWorksheet('Dashboard');
  d.columns = [{ width: 30 }, { width: 16 }, { width: 14 }, { width: 12 }, { width: 10 }];
  d.addRow([`${report.monthName} · Activity Report`]).font = { bold: true, size: 16, color: { argb: NAVY } };
  d.addRow([`${faculty?.name ?? ''} (${faculty?.code ?? ''}) · Advantage Pro`]);
  d.addRow([]);
  [
    ['Total working time', hm(kpi.total)],
    ['Working days', `${kpi.workingDays} of ${kpi.calendarDays}`],
    ['Average day', hm(kpi.averageDay)],
    ['Longest day', kpi.longest ? `${hm(kpi.longest.minutes)} (${kpi.longest.dayName} ${kpi.longest.day})` : '-'],
    ['Performance time (all except Others)', hm(kpi.performance)],
    ['Class and seminar', hm(kpi.classSeminar)],
    ['Course preparation / learning', hm(kpi.preparation)],
    ['Self learning / sharing', hm(kpi.selfLearning)],
    ['Others (counted separately)', hm(kpi.others)],
    ['Sessions delivered', `${kpi.sessions} (${kpi.classes} classes, ${kpi.seminars} seminars)`],
  ].forEach((r) => (d.addRow(r).getCell(1).font = { bold: true }));
  d.addRow([]);
  head(d.addRow(['Activity type', 'Hours', 'h:mm', 'Share', 'Days']));
  groups.forEach((x) => d.addRow([x.label, hours1(x.minutes), hmm(x.minutes), +(x.share * 100).toFixed(1), x.days]));
  foot(d.addRow(['All types', hours1(kpi.total), hm(kpi.total), 100, kpi.workingDays]));

  // Weekly
  const wk = sheet(wb, 'Weekly', 'Weekly summary', 'Weeks run Monday to Sunday and are cut at the month ends.', [
    { key: 'week', header: 'Week', width: 8 }, { key: 'dates', header: 'Dates', width: 10 }, { key: 'days', header: 'Days', width: 6 },
    ...shown.map((x) => ({ key: x.key, header: x.label, width: 12 })),
    { key: 'total', header: 'Total (hours)', width: 12 }, { key: 'hmm', header: 'Total (h:mm)', width: 11 }, { key: 'per', header: 'Per day', width: 9 },
  ]);
  weeks.forEach((w) => wk.addRow({ week: w.label, dates: `${w.from}-${w.to}`, days: w.days, ...Object.fromEntries(shown.map((k) => [k.key, w.byGroup[k.key] ? hours1(w.byGroup[k.key]) : null])), total: hours1(w.minutes), hmm: hmm(w.minutes), per: w.days ? hmm(Math.round(w.minutes / w.days)) : '' }));
  foot(wk.addRow({ week: 'Month', days: kpi.workingDays, ...Object.fromEntries(shown.map((k) => [k.key, hours1(g(k.key))])), total: hours1(kpi.total), hmm: hm(kpi.total), per: hmm(kpi.averageDay) }));

  // Topics
  const tp = sheet(wb, 'Topics', 'Where the time went', 'Every entry grouped by what it was about, split by activity type.', [
    { key: 'topic', header: 'Topic', width: 40 }, { key: 'entries', header: 'Entries', width: 8 }, { key: 'hours', header: 'Hours', width: 9 }, { key: 'share', header: 'Share %', width: 9 },
    ...REPORT_GROUPS.map((x) => ({ key: x.key, header: x.label, width: 12 })), { key: 'notes', header: 'What it covers', width: 70 },
  ]);
  topics.forEach((t) => tp.addRow({ topic: t.topic, entries: t.entries, hours: hours1(t.minutes), share: +(t.share * 100).toFixed(1), ...Object.fromEntries(REPORT_GROUPS.map((k) => [k.key, t.byGroup[k.key] ? hours1(t.byGroup[k.key]) : null])), notes: t.notes }));
  foot(tp.addRow({ topic: 'Month', entries: kpi.entries, hours: hours1(kpi.total), share: 100 }));

  // Calendar
  const cal = wb.addWorksheet('Calendar');
  cal.columns = [{ width: 9 }, ...Array(7).fill({ width: 13 }), { width: 12 }];
  cal.addRow([`Calendar view · ${report.monthName}`]).font = { bold: true, size: 14, color: { argb: NAVY } };
  head(cal.addRow(['Week', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week total']));
  const maxDay = Math.max(1, ...days.map((x) => x.minutes));
  weeks.forEach((w) => {
    const vals = Array(7).fill('');
    const shades = Array(7).fill(null);
    days.filter((x) => x.week === w.week).forEach((x) => {
      const col = (x.dow + 6) % 7;
      vals[col] = `${x.day}\n${x.minutes ? hmm(x.minutes) : '-'}${x.minutes ? `\n${x.first}-${x.last}` : ''}`;
      shades[col] = x.minutes ? x.minutes / maxDay : 0;
    });
    const r = cal.addRow([w.label, ...vals, hm(w.minutes)]);
    r.height = 48;
    r.eachCell((c, i) => {
      c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
      const s = shades[i - 2];
      if (s) {
        const v = Math.round(255 - 140 * s).toString(16).padStart(2, '0');
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${v}${Math.round(255 - 90 * s).toString(16).padStart(2, '0')}FF` } };
      }
    });
  });

  // Daily summary: every day with its entries (the old Daily and Log sheets in one), last sheet before Issues
  const ds = sheet(wb, 'Daily summary', 'Daily summary', `Every day of the month with its ${log.length} entries: entry time IN, end time OUT, hours by activity type, and each entry. Hours are Time To minus Time From.`, [
    { key: 'date', header: 'Date', width: 12 }, { key: 'day', header: 'Day', width: 6 }, { key: 'week', header: 'Week', width: 6 },
    { key: 'inT', header: 'Entry time IN', width: 10 }, { key: 'outT', header: 'End Time OUT', width: 10 },
    { key: 'dayHours', header: 'Day hours by type', width: 40 },
    { key: 'from', header: 'From', width: 7 }, { key: 'to', header: 'To', width: 7 }, { key: 'minutes', header: 'Minutes', width: 8 }, { key: 'hours', header: 'Hours', width: 7 },
    { key: 'type', header: 'Type', width: 22 }, { key: 'topic', header: 'Topic', width: 36 }, { key: 'in', header: 'Faculty in', width: 11 }, { key: 'details', header: 'Session / chapter details', width: 70 },
  ]);
  days.filter((x) => !x.future || x.entries.length).forEach((x) => {
    const byType = shown.filter((k) => x.byGroup[k.key] > 0).map((k) => `${k.label} ${hours1(x.byGroup[k.key]).toFixed(2)}`).join(' · ');
    const hr = ds.addRow({ date: x.date, day: x.dayName, week: x.week, inT: x.first || '-', outT: x.last || '-', dayHours: byType || attendance[x.date]?.label || (x.dow === 0 ? 'Sunday' : 'No entry') });
    hr.eachCell((c) => { c.font = { bold: true, color: { argb: NAVY } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: x.dow === 0 ? 'FFF3F5F9' : FOOT } }; });
    // v105: a day without an entry that is not a Sunday, holiday or leave (No entry / Absent / Report not submitted) is red
    if (!x.entries.length && x.dow !== 0 && (!attendance[x.date] || ['A', '#'].includes(attendance[x.date].mark))) hr.getCell('dayHours').font = { bold: true, color: { argb: 'FFD92D20' } };
    x.entries.forEach((e) => {
      const r = ds.addRow({ from: e.timeFrom, to: e.timeTo, minutes: e.minutes, hours: +(e.minutes / 60).toFixed(2), type: ACTIVITY_LABEL[e.activityType], topic: topicOf(e, courses), in: e.facultyIn, details: sessionDetails(e) });
      ['topic', 'details'].forEach((k) => (r.getCell(k).alignment = { wrapText: true, vertical: 'top' }));
    });
  });
  foot(ds.addRow({ date: 'Month total', dayHours: `${kpi.workingDays} working days of ${kpi.calendarDays}`, minutes: kpi.total, hours: hours1(kpi.total), type: `${kpi.entries} entries` }));
  ds.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Issues faced on any activity (over 1 hour in red)
  const issues = report.issues || [];
  const is = sheet(wb, 'Issues', 'Issues faced', issues.length ? `${issues.length} issue(s); ${issues.filter((i) => i.over1h).length} lasted more than 1 hour (red).` : 'No issue was recorded this month.', [
    { key: 'date', header: 'Date', width: 12 }, { key: 'time', header: 'Time', width: 12 }, { key: 'activity', header: 'Activity', width: 22 }, { key: 'place', header: 'Place', width: 26 }, { key: 'course', header: 'Course / Batch', width: 18 },
    { key: 'type', header: 'Issue type', width: 24 }, { key: 'minutes', header: 'Minutes lost', width: 12 }, { key: 'over', header: 'Over 1 hour', width: 11 }, { key: 'details', header: 'Details', width: 60 },
  ]);
  issues.forEach((i) => {
    const row = is.addRow({ date: i.activityDate, time: `${i.timeFrom}-${i.timeTo}`, activity: ACTIVITY_LABEL[i.activityType] || i.activityType, place: i.place, course: i.course, type: i.type, minutes: i.minutes, over: i.over1h ? 'Yes' : 'No', details: i.details });
    if (i.over1h) row.eachCell((c) => (c.font = { bold: true, color: { argb: 'FFB42318' } }));
  });
  if (issues.length) foot(is.addRow({ date: 'Total', minutes: issues.reduce((t, i) => t + i.minutes, 0), over: `${issues.filter((i) => i.over1h).length} over 1 hour` }));

  // Biometric Time In / Out vs entries
  if (biometric?.hasData) {
    const bs = sheet(wb, 'Biometric', 'Biometric time in / out vs entries', biometric.month ? `No of records ${biometric.month.records ?? '-'} · No of holidays ${biometric.month.holidays ?? '-'}` : '', [
      { key: 'date', header: 'Date', width: 12 }, { key: 'bioIn', header: 'Bio In', width: 8 }, { key: 'start', header: 'Entries start', width: 10 }, { key: 'inDiff', header: 'In diff', width: 9 },
      { key: 'bioOut', header: 'Bio Out', width: 8 }, { key: 'end', header: 'Entries end', width: 10 }, { key: 'outDiff', header: 'Out diff', width: 9 },
      { key: 'bioHrs', header: 'Bio hrs', width: 8 }, { key: 'entHrs', header: 'Entered hrs', width: 10 }, { key: 'hrsDiff', header: 'Hours diff', width: 10 }, { key: 'status', header: 'Status', width: 18 },
    ]);
    biometric.rows.forEach((r) => {
      const row = bs.addRow({
      date: r.date, bioIn: r.timeIn || '-', start: r.entryStart || '-', inDiff: signedHm(r.inDiff), bioOut: r.timeOut || '-', end: r.entryEnd || '-', outDiff: signedHm(r.outDiff),
      bioHrs: r.bioMinutes === null ? '-' : hmm(r.bioMinutes), entHrs: r.enteredMinutes ? hmm(r.enteredMinutes) : '-', hrsDiff: signedHm(r.hoursDiff), status: r.status,
      });
      // two text colours per record: Bio hrs blue, Entered hrs amber (no cell fill); the difference is red when entries are short
      row.getCell('bioHrs').font = { bold: true, color: { argb: 'FF1D4ED8' } };
      row.getCell('entHrs').font = { bold: true, color: { argb: 'FFB45309' } };
      if (r.hoursDiff !== null && r.hoursDiff !== undefined) row.getCell('hrsDiff').font = { bold: true, color: { argb: Math.abs(r.hoursDiff) <= 30 ? 'FF027A48' : 'FFB42318' } };
    });
    const s = biometric.summary;
    foot(bs.addRow({ date: 'Total', bioHrs: hmm(s.bioMinutes), entHrs: hmm(s.enteredMinutes), hrsDiff: signedHm(s.bioMinutes - s.enteredMinutes), status: `${s.present} present` }));
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${report.monthName} Activity Report - ${faculty?.name ?? ''}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
