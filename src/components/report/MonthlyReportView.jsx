import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ACTIVITY_LABEL, facultyInLabel } from '../../utils/constants';
import { entrySummary, sessionDetails } from '../../utils/entry';
import { REPORT_GROUPS, groupOf, dateLabel, hm, hmm, hours1, pct, signedHm, topicOf, dayCounts } from '../../utils/monthlyReport';
import { cn } from '../../utils/cn';
import { formatDateTime, personLabel } from '../../utils/format';

const NAVY = '#0f2a4d';
const HEAD = '#dfe9f8';
const FOOT = '#eef3fb';
const tick = { fontSize: 11, fill: '#5b6478' };

function Section({ no, title, note, children, className, breakBefore }) {
  return (
    <section className={cn('report-section', breakBefore && 'report-break', className)}>
      <h2 className="border-b-2 pb-1 text-[15px] font-bold" style={{ color: NAVY, borderColor: NAVY }}>
        {no && <span className="mr-2">{no}</span>}
        {title}
      </h2>
      {note && <p className="mt-1 text-xs text-ink-500 italic">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Kpi({ label, value, sub, color }) {
  return (
    <div className="border-t-4 bg-[#f3f5f9] px-3 py-3" style={{ borderColor: color || NAVY }}>
      <p className="text-[10px] font-semibold tracking-wide text-ink-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: NAVY }}>{value}</p>
      {sub && <p className="mt-1 text-[11px] text-ink-500">{sub}</p>}
    </div>
  );
}

const Th = ({ children, className }) => <th className={cn('px-2 py-2 text-[11px] font-semibold whitespace-nowrap text-[#0f2a4d]', className)}>{children}</th>;
const Td = ({ children, className, ...rest }) => <td className={cn('px-2 py-1.5 tabular-nums', className)} {...rest}>{children}</td>;
const dash = (min) => (min ? hours1(min).toFixed(2) : '-');

function ChartBox({ title, height = 300, children }) {
  return (
    <div className="chart-box rounded border border-ink-200 p-3">
      <p className="mb-2 text-center text-sm font-bold" style={{ color: NAVY }}>{title}</p>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </div>
  );
}

// v105: the name of each bar part is written on the part (readable on a black-and-white printout); small parts stay blank.
// v110: name + hours only when the segment is wide enough for the text; otherwise just the hours (the legend gives the names), so letters never overlap.
const segLabel = (name, _minW, minH) => ({ x, y, width, height, value }) => {
  if (!(value > 0) || height < minH) return null;
  const num = Number(value).toFixed(1);
  const full = `${name} ${num}`;
  const text = width >= full.length * 4.6 + 6 ? full : width >= num.length * 5 + 4 ? num : null;
  return text ? (
    <text x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="central" fontSize={8} fontWeight={600} fill="#fff" stroke="rgba(0,0,0,0.35)" strokeWidth={0.4}>{text}</text>
  ) : null;
};
// Two-line axis label ("Week 2" over "46h 30m") so neighbouring week labels do not run into each other.
const WeekTick = ({ x, y, payload }) => {
  const [a, b] = String(payload.value).split(' · ');
  return (
    <text x={x} y={y + 12} textAnchor="middle" fontSize={10} fill="#5b6478"><tspan x={x}>{a}</tspan><tspan x={x} dy={12}>{b}</tspan></text>
  );
};
const legendProps = { iconType: 'square', iconSize: 9, wrapperStyle: { fontSize: 11 } };
const tooltipProps = { formatter: (v, n) => [`${v} h`, n], contentStyle: { fontSize: 12 } };

/** The monthly report, laid out like the September activity report sample. Printable (A4 portrait). */
/** v74: dates without a daily entry. Open until 12 midnight of the next day; after that overdue. */
function MissingNotice({ missing }) {
  if (!missing?.length) return null;
  const overdue = missing.filter((m) => m.overdue);
  const open = missing.filter((m) => !m.overdue);
  return (
    <div className="no-print rounded-lg border border-warning-600/30 bg-warning-50 px-4 py-3 text-[12px] text-warning-700" role="status">
      <p className="font-semibold">Daily entry is incomplete for {missing.length} date{missing.length === 1 ? '' : 's'}.</p>
      {overdue.length > 0 && <p className="mt-1 text-danger-700">Not entered (deadline passed): <b className="text-danger-700">{overdue.map((m) => dateLabel(m.date)).join(', ')}</b></p>}
      {open.length > 0 && <p className="mt-1">Incomplete, enter by 12 midnight of {open.map((m) => `${dateLabel(m.deadline)} (for ${dateLabel(m.date)})`).join(', ')}.</p>}
      <p className="mt-1 text-[11px]">If an entry is still missing 72 hours after its day, the login becomes inactive (a missed Dec 3 means inactive from Dec 7 morning). Sundays, holidays and declared Leave / Week off are not counted.</p>
    </div>
  );
}

// v89: a day without an entry shows what the attendance sheet says (Absent, Week off, Holiday, Leave ...).
const ATT_TONE = { W: 'bg-info-50 text-info-700', H: 'bg-success-50 text-success-700', X: 'bg-warning-50 text-warning-700', C: 'bg-warning-50 text-warning-700', E: 'bg-warning-50 text-warning-700', P: 'bg-warning-50 text-warning-700', O: 'bg-success-50 text-success-700', A: 'bg-danger-50 text-danger-700', '#': 'bg-danger-50 text-danger-700' };

export default function MonthlyReportView({ report, faculty, courses, biometric, missing, attendance = {} }) {
  const { days, weeks, groups, topics, log } = report;
  const counts = dayCounts(days, attendance, biometric?.rows);
  const kpi = { ...report.kpi, workingDays: counts.workingDays }; // v118: days with an entry (Day by day chart); averageDay uses the same count
  const issues = report.issues || [];
  const longIssues = issues.filter((i) => i.over1h);
  const used = groups.filter((g) => g.minutes > 0);
  const series = used.length ? used : groups.slice(0, 1);
  const dayData = days.map((d) => ({ label: d.label, total: d.minutes ? hours1(d.minutes) : null, ...Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, hours1(d.byGroup[g.key])])) }));
  const weekData = weeks.map((w) => ({ label: `${w.label} · ${hm(w.minutes)}`, ...Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, hours1(w.byGroup[g.key])])) }));
  const topicData = topics.slice(0, 10).map((t) => ({ topic: t.topic, ...Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, hours1(t.byGroup[g.key])])) }));
  const rest = kpi.total - kpi.performance - kpi.others; // v110: time in neither performance nor Others
  const maxDay = Math.max(1, ...days.map((d) => d.minutes));
  const lastIdx = (row) => [...series].reverse().find((g) => row[g.key] > 0)?.key;

  // Calendar grid: Monday-first rows.
  const lead = (days[0].dow + 6) % 7;
  const cells = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const calRows = [];
  for (let i = 0; i < cells.length; i += 7) calRows.push(cells.slice(i, i + 7));

  return (
    <div id="monthly-report" className="report space-y-8 bg-white p-4 text-[12px] text-ink-800 sm:p-6">
      <MissingNotice missing={missing} />
      <header className="flex flex-wrap items-end justify-between gap-4 border-l-4 border-brand-500 px-5 py-4" style={{ background: HEAD, color: NAVY }}>
        <div>
          <h1 className="text-2xl font-bold">{report.monthName} · Activity Report</h1>
          <p className="mt-1 text-sm">{faculty ? `${personLabel(faculty)}` : ''} · Advantage Pro</p>
          <p className="mt-1 text-[11px] text-ink-600">Built from the {kpi.entries} entries of the daily activity report for {report.monthName}. Others is shown in its own column.</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold tracking-widest text-ink-600 uppercase">Total working time</p>
          <p className="text-4xl font-bold tabular-nums">{hm(kpi.total)}</p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        <Kpi label="Total batches taken" value={report.batchStats?.batches ?? '-'} sub="Batches running in this month" color="#8b5cf6" />
        <Kpi label="Total students trained" value={report.batchStats?.students ?? '-'} sub="Total Students of those batches" color="#8b5cf6" />
        <Kpi label="Total sessions" value={kpi.entries} sub="Entries made in the month" color={NAVY} />
        <Kpi label="Working days" value={kpi.workingDays} sub={`of ${kpi.calendarDays} calendar days`} color={NAVY} />
        <Kpi label="Average day" value={hm(kpi.averageDay)} sub="per working day" color={NAVY} />
        <Kpi label="Longest day" value={kpi.longest ? hm(kpi.longest.minutes) : '-'} sub={kpi.longest ? `${kpi.longest.dayName} ${kpi.longest.day}` : ''} color={NAVY} />
        <Kpi label="Performance time" value={hm(kpi.performance)} sub={`${pct(kpi.total ? kpi.performance / kpi.total : 0)} of logged time`} color="#1f9d55" />
        <Kpi label="Class" value={hm(kpi.classMinutes)} sub={`${pct(kpi.total ? kpi.classMinutes / kpi.total : 0)} of logged time`} color="#2b78d6" />
        <Kpi label="Seminar / Work Shop" value={hm(kpi.seminarMinutes)} sub={`${pct(kpi.total ? kpi.seminarMinutes / kpi.total : 0)} of logged time`} color="#e8663d" />
        <Kpi label="Course preparation / learning" value={hm(kpi.preparation)} sub={`${pct(kpi.total ? kpi.preparation / kpi.total : 0)} of logged time`} color="#e9a20a" />
        <Kpi label="Self learning / sharing" value={hm(kpi.selfLearning)} sub={`${pct(kpi.total ? kpi.selfLearning / kpi.total : 0)} of logged time`} color="#2b78d6" />
        <Kpi label="Faculty development" value={hm(kpi.facultyDevelopment)} sub={`${pct(kpi.total ? kpi.facultyDevelopment / kpi.total : 0)} of logged time`} color="#0ea5a4" />
        <Kpi label="Others" value={hm(kpi.others)} sub={`${pct(kpi.total ? kpi.others / kpi.total : 0)}, counted separately`} color="#8a93a6" />
      </div>
      <p className="-mt-5 text-[11px] text-ink-500 italic">Performance time = class + seminar + course preparation + self learning + faculty development. Total working time = performance time + Others{rest > 0 ? ` + ${hm(rest)} of Database, Software, Travel and Marketing Support` : ''}.</p>

      <Section no="1" title="Day by day" note="Each column is one calendar day, stacked by activity type, with the day's total above it. Days without a column had nothing logged.">
        <ChartBox title="Working hours per day" height={320}>
          <BarChart data={dayData} margin={{ top: 18, right: 8, left: -14, bottom: 4 }}>
            <CartesianGrid stroke="#e6e9ef" vertical={false} />
            <XAxis dataKey="label" tick={{ ...tick, fontSize: 10 }} angle={-90} textAnchor="end" height={50} interval={0} />
            <YAxis tick={tick} />
            <Tooltip {...tooltipProps} />
            <Legend {...legendProps} />
            {series.map((g) => (
              <Bar key={g.key} dataKey={g.key} name={g.label} stackId="a" fill={g.color} isAnimationActive={false}>
                <LabelList dataKey="total" position="top" content={({ x, y, width, value, index }) => (lastIdx(dayData[index]) === g.key && value ? <text x={x + width / 2} y={y - 4} textAnchor="middle" fontSize={10} fontWeight={700} fill={NAVY}>{value.toFixed(1)}</text> : null)} />
              </Bar>
            ))}
          </BarChart>
        </ChartBox>
      </Section>

      <div className="print-2col grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section no="2" title="Time by activity type" note="Share of the month's working time. Others is listed separately and is not part of activity performance.">
          <ChartBox title="Share of working time by type" height={300}>
            <PieChart margin={{ top: 12, right: 16, bottom: 4, left: 16 }}>
              <Pie data={used} dataKey="minutes" nameKey="label" innerRadius="40%" outerRadius="72%" paddingAngle={1} isAnimationActive={false} label={({ share, x, y, textAnchor }) => (share >= 0.03 ? <text x={x} y={y} textAnchor={textAnchor} dominantBaseline="central" fontSize={11} fontWeight={700} fill={NAVY}>{`${Math.round(share * 100)}%`}</text> : null)} labelLine>
                {used.map((g) => <Cell key={g.key} fill={g.color} />)}
              </Pie>
              <Legend {...legendProps} layout="horizontal" align="center" verticalAlign="bottom" formatter={(v, e) => `${v} · ${hm(e.payload.minutes)} (${Math.round(e.payload.share * 100)}%)`} />
              <Tooltip formatter={(v, n) => [hm(v), n]} contentStyle={{ fontSize: 12 }} />
            </PieChart>
          </ChartBox>
        </Section>
        <Section no="3" title="Week by week" note="Weeks run Monday to Sunday, cut at the month ends. The label under each bar is the week's total.">
          <ChartBox title="Hours per week" height={300}>
            <BarChart data={weekData} margin={{ top: 8, right: 8, left: -14, bottom: 4 }}>
              <CartesianGrid stroke="#e6e9ef" vertical={false} />
              <XAxis dataKey="label" tick={<WeekTick />} interval={0} height={40} />
              <YAxis tick={tick} />
              <Tooltip {...tooltipProps} />
              <Legend {...legendProps} />
              {series.map((g) => <Bar key={g.key} dataKey={g.key} name={g.label} stackId="w" fill={g.color} isAnimationActive={false}><LabelList dataKey={g.key} content={segLabel(g.label, 46, 12)} /></Bar>)}
            </BarChart>
          </ChartBox>
        </Section>
      </div>

      <div className="print-2col grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead style={{ background: HEAD }}><tr><Th className="text-left">Activity type</Th><Th className="text-right">Hours</Th><Th className="text-right">h:mm</Th><Th className="text-right">Share</Th><Th className="text-right">Days</Th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key} className="border-b border-ink-100">
                  <Td className="font-semibold"><span className="mr-2 inline-block size-2.5 rounded-sm align-middle" style={{ background: g.color }} />{g.label}</Td>
                  <Td className="text-right">{g.minutes ? hours1(g.minutes).toFixed(1) : '-'}</Td>
                  <Td className="text-right">{g.minutes ? hmm(g.minutes) : '-'}</Td>
                  <Td className="text-right">{pct(g.share)}</Td>
                  <Td className="text-right">{g.days}</Td>
                </tr>
              ))}
            </tbody>
            <tfoot style={{ background: FOOT, color: NAVY }} className="font-bold"><tr><Td>All types</Td><Td className="text-right">{hours1(kpi.total).toFixed(1)}</Td><Td className="text-right">{hm(kpi.total)}</Td><Td className="text-right">100.0%</Td><Td className="text-right">{kpi.workingDays}</Td></tr></tfoot>
          </table>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead style={{ background: HEAD }}><tr><Th className="text-left">Week</Th><Th className="text-left">Dates</Th><Th className="text-right">Days</Th><Th className="text-right">Hours</Th><Th className="text-right">h:mm</Th><Th className="text-right">Per day</Th></tr></thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week} className="border-b border-ink-100">
                  <Td className="font-semibold">{w.label}</Td>
                  <Td>{`${w.from}-${w.to} ${report.monthName.split(' ')[0].slice(0, 3)}`}</Td>
                  <Td className="text-right">{w.days}</Td>
                  <Td className="text-right">{hours1(w.minutes).toFixed(1)}</Td>
                  <Td className="text-right">{hmm(w.minutes)}</Td>
                  <Td className="text-right">{w.days ? hmm(Math.round(w.minutes / w.days)) : '-'}</Td>
                </tr>
              ))}
            </tbody>
            <tfoot style={{ background: FOOT, color: NAVY }} className="font-bold"><tr><Td>Month</Td><Td /><Td className="text-right">{kpi.workingDays}</Td><Td className="text-right">{hours1(kpi.total).toFixed(1)}</Td><Td className="text-right">{hm(kpi.total)}</Td><Td className="text-right">{hmm(kpi.averageDay)}</Td></tr></tfoot>
          </table>
        </div>
      </div>

      <Section no="4" title="Where the time went" note="Every entry grouped by what it was about (course, seminar, marketing type, Others heading), split by activity type." breakBefore>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[3fr_2fr]">
          <ChartBox title="Hours by topic, split by activity type" height={Math.max(220, topicData.length * 36 + 60)}>
            <BarChart data={topicData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid stroke="#e6e9ef" horizontal={false} />
              <XAxis type="number" tick={tick} />
              <YAxis type="category" dataKey="topic" width={190} tick={{ ...tick, fontSize: 10 }} />
              <Tooltip {...tooltipProps} />
              <Legend {...legendProps} />
              {series.map((g) => <Bar key={g.key} dataKey={g.key} name={g.label} stackId="t" fill={g.color} isAnimationActive={false}><LabelList dataKey={g.key} content={segLabel(g.label, 70, 12)} /></Bar>)}
            </BarChart>
          </ChartBox>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead style={{ background: HEAD }}><tr><Th className="text-left">Topic</Th><Th className="text-right">Entries</Th><Th className="text-right">Hours</Th><Th className="text-right">Share</Th></tr></thead>
              <tbody>
                {topics.map((t) => (
                  <tr key={t.topic} className="border-b border-ink-100">
                    <Td className="font-semibold">{t.topic}</Td>
                    <Td className="text-right">{t.entries}</Td>
                    <Td className="text-right" ><span className="inline-block px-1" style={{ background: `linear-gradient(90deg, #b9d3f5 ${Math.round(t.share * 100)}%, transparent 0)` }}>{hours1(t.minutes).toFixed(1)}</span></Td>
                    <Td className="text-right">{pct(t.share)}</Td>
                  </tr>
                ))}
              </tbody>
              <tfoot style={{ background: FOOT, color: NAVY }} className="font-bold"><tr><Td>Month</Td><Td className="text-right">{kpi.entries}</Td><Td className="text-right">{hours1(kpi.total).toFixed(1)}</Td><Td className="text-right">100.0%</Td></tr></tfoot>
            </table>
          </div>
        </div>
      </Section>

      <Section title="Weekly summary" note="Weeks run Monday to Sunday and are cut at the month ends.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse">
            <thead style={{ background: HEAD }}>
              <tr><Th>Week</Th><Th className="text-left">Dates</Th><Th className="text-right">Days</Th>{series.map((g) => <Th key={g.key} className="text-right">{g.label}</Th>)}<Th className="text-right">Total (hours)</Th><Th className="text-right">Total (h:mm)</Th><Th className="text-right">Per day</Th></tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week} className="border-b border-ink-100">
                  <Td className="text-center font-semibold">{w.week}</Td>
                  <Td>{`${w.from}-${w.to}`}</Td>
                  <Td className="text-right">{w.days}</Td>
                  {series.map((g) => <Td key={g.key} className="text-right">{dash(w.byGroup[g.key])}</Td>)}
                  <Td className="text-right font-bold">{dash(w.minutes)}</Td>
                  <Td className="text-right">{hmm(w.minutes)}</Td>
                  <Td className="text-right">{w.days ? hmm(Math.round(w.minutes / w.days)) : '-'}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Calendar view" note="Hours worked each day. Shading runs from white (nothing logged) to blue (the month's longest day). Each box shows the hours and the first start to last finish." breakBefore>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-center">
            <thead style={{ background: HEAD }}><tr><Th>Week</Th>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Th key={d}>{d}</Th>)}<Th>Week total</Th></tr></thead>
            <tbody>
              {calRows.map((row, i) => {
                const wk = row.find(Boolean)?.week;
                const w = weeks[wk - 1];
                return (
                  <tr key={i}>
                    <td className="px-2 font-bold" style={{ color: NAVY }}>Week {wk}</td>
                    {row.map((d, j) => (
                      <td key={j} className="border border-ink-200 p-0 align-top">
                        {d && (
                          <div>
                            <p className="px-1.5 pt-1 text-left text-[10px] font-semibold text-ink-500">{d.day}</p>
                            <p className="py-2 text-lg font-bold tabular-nums" style={{ background: d.minutes ? `rgba(43,120,214,${0.15 + 0.6 * (d.minutes / maxDay)})` : '#f5f7fb', color: NAVY }}>{d.minutes ? hmm(d.minutes) : '-'}</p>
                            <p className="h-5 text-[10px] text-ink-500">{d.minutes ? `${d.first}-${d.last}` : ''}</p>
                          </div>
                        )}
                      </td>
                    ))}
                    <td className="bg-[#f3f5f9] px-2 text-[15px] font-bold" style={{ color: NAVY }}>{w ? hm(w.minutes) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      {biometric && <BiometricSection biometric={biometric} days={days} counts={counts} />}

      <Section
        title="Issues faced"
        note={issues.length ? `${issues.length} issue(s) this month, ${hm(issues.reduce((t, i) => t + i.minutes, 0))} lost. ${longIssues.length} of them lasted more than 1 hour (marked red).` : 'No issue was recorded this month.'}
      >
        {issues.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-[11px]">
              <thead style={{ background: HEAD }}>
                <tr>
                  <Th className="text-left">Date</Th><Th>Time</Th><Th className="text-left">Activity</Th><Th className="text-left">Place</Th><Th className="text-left">Course / Batch</Th>
                  <Th className="text-left">Issue type</Th><Th className="text-right">Minutes lost</Th><Th className="text-left">Details</Th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i) => (
                  <tr key={i.id} className={cn('border-b border-ink-100', i.over1h && 'bg-danger-50')}>
                    <Td className="whitespace-nowrap">{dateLabel(i.activityDate)}</Td>
                    <Td className="text-center whitespace-nowrap">{i.timeFrom}–{i.timeTo}</Td>
                    <Td>{ACTIVITY_LABEL[i.activityType] || i.activityType}</Td>
                    <Td>{i.place}</Td>
                    <Td>{i.course || '-'}</Td>
                    <Td>{i.type}</Td>
                    <Td className={cn('text-right tabular-nums', i.over1h && 'font-bold text-danger-700')}>{hm(i.minutes)}{i.over1h ? ' (over 1 hour)' : ''}</Td>
                    <Td>{i.details}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Daily summary" note={`Every day of the month with its ${log.length} entries: entry time IN, end time OUT, hours by activity type, and each entry's time, type, topic and details. Hours are Time To minus Time From.`} breakBefore>
        <div className="overflow-x-auto">
          <table className="daily-summary w-full min-w-[720px] border-collapse text-[11px]">
            <thead style={{ background: HEAD }}>
              <tr><Th className="text-left">Time</Th><Th className="text-right">Hours</Th><Th className="text-left">Type</Th><Th className="text-left">Topic</Th><Th className="text-left">In</Th><Th className="text-left">Session / chapter details</Th></tr>
            </thead>
            {days.filter((d) => !d.future || d.entries.length).map((d) => (
              <tbody key={d.date} className="day-block">
                <tr className="day-head" style={{ background: d.dow === 0 ? '#f3f5f9' : '#eef3fb' }}>
                  <td colSpan={6} className="px-2 py-1.5 font-semibold" style={{ color: NAVY }}>
                    {dateLabel(d.date)} · {d.dayName} · Week {d.week}
                    {d.entries.length > 0 && <span className="ml-2 font-normal">Entry time IN <b>{d.first}</b> · End Time OUT <b>{d.last}</b></span>}
                    {series.filter((g) => d.byGroup[g.key] > 0).map((g) => (
                      <span key={g.key} className="ml-2 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium text-white" style={{ background: g.color }}>{g.label} {dash(d.byGroup[g.key])}</span>
                    ))}
                  </td>
                </tr>
                {d.entries.length === 0 ? (
                  <tr className="border-b border-ink-100">
                    <td colSpan={6} className="px-2 py-1.5 text-ink-400">
                      {attendance[d.date] ? (
                        <span className={cn('rounded px-1.5 py-0.5 font-medium', ATT_TONE[attendance[d.date].mark])}>{attendance[d.date].label}</span>
                      ) : d.dow === 0 ? 'Sunday' : <span className="rounded bg-danger-50 px-1.5 py-0.5 font-semibold text-danger-700">No entry</span>}
                    </td>
                  </tr>
                ) : (
                  d.entries.map((e) => {
                    const g = REPORT_GROUPS.find((x) => x.key === groupOf(e.activityType));
                    return (
                      <tr key={e.id} className="border-b border-ink-100 align-top">
                        <Td className="whitespace-nowrap">{e.timeFrom}–{e.timeTo}</Td>
                        <Td className="text-right">{hours1(e.minutes).toFixed(2)}</Td>
                        <Td><span className="mr-1 inline-block size-2 rounded-sm" style={{ background: g.color }} />{ACTIVITY_LABEL[e.activityType]}</Td>
                        <Td>{topicOf(e, courses)}</Td>
                        <Td className="whitespace-nowrap">{facultyInLabel(e.facultyIn)}</Td>
                        <Td className="text-ink-600">{sessionDetails(e)}</Td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            ))}
            <tfoot style={{ background: FOOT, color: NAVY }} className="font-bold">
              <tr>
                <Td className="text-right" colSpan={1}>Month total</Td>
                <Td className="text-right">{hours1(kpi.total).toFixed(2)}</Td>
                <Td colSpan={4}>{kpi.workingDays} working days of {kpi.calendarDays} · {series.map((g) => `${g.label} ${dash(groups.find((x) => x.key === g.key).minutes)}`).join(' · ')}</Td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Section>

      <p className="text-[10px] text-ink-400 italic">Source: Daily Activity entries, Advantage Pro. Generated {formatDateTime(new Date().toISOString())}.</p>
    </div>
  );
}

const BIO_TONE = {
  Present: 'bg-success-50 text-success-700',
  'Missing out punch': 'bg-warning-50 text-warning-700',
  'No entries': 'bg-warning-50 text-warning-700',
  'No biometric': 'bg-ink-100 text-ink-600',
  'Holiday (H)': 'bg-success-50 text-success-700',
  C: 'bg-brand-50 text-brand-700',
};

/** Biometric Time In / Out against the first start and last finish of the day's entries. */
function BiometricSection({ biometric, days, counts }) {
  const { rows, summary } = biometric;
  return (
    <Section
      title="Biometric time in / out vs entries"
      note="Time In / Time Out from the biometric file next to the first start and last finish of the day's entries. In diff + means entries start after punch-in; Out diff + means punch-out is after the last entry." 
      breakBefore
    >
      {!biometric.hasData ? (
        <p className="text-[12px] text-ink-500">No biometric data has been imported for this person and month. Master › Biometric reads the device files.</p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            <Kpi label="Days" value={summary.days} />
            <Kpi label="Present" value={counts.present} sub="Days with an entry, plus O (on duty) days" color="#079455" />
            <Kpi label="Holiday (H) / Leave (L)" value={`${counts.holidayDays} / ${counts.leaveDays}`} sub="H: declared by Admin. L: leave or week off" />
            <Kpi label="Missing out punch" value={summary.missingOut} color="#dc6803" />
            <Kpi label="No entries" value={summary.noEntries} color="#dc6803" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-[11px]">
              <thead style={{ background: HEAD }}>
                <tr>
                  <Th className="text-left">Date</Th><Th className="text-left">Day</Th>
                  <Th>Bio In</Th><Th>Entries start</Th><Th className="text-right">In diff</Th>
                  <Th>Bio Out</Th><Th>Entries end</Th><Th className="text-right">Out diff</Th>
                  <Th className="text-left">Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.date} className="border-b border-ink-100">
                    <Td className="whitespace-nowrap">{dateLabel(r.date)}</Td>
                    <Td>{days.find((d) => d.date === r.date)?.dayName}</Td>
                    <Td className="text-center">{r.timeIn || '-'}</Td>
                    <Td className="text-center">{r.entryStart || '-'}</Td>
                    <Td className="text-right">{signedHm(r.inDiff)}</Td>
                    <Td className="text-center">{r.timeOut || '-'}</Td>
                    <Td className="text-center">{r.entryEnd || '-'}</Td>
                    <Td className="text-right">{signedHm(r.outDiff)}</Td>
                    <Td><span className={cn('rounded px-1.5 py-0.5 font-medium whitespace-nowrap', BIO_TONE[r.status])} title={r.holiday || undefined}>{r.status}</span></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Section>
  );
}
