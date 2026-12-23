import { facultyInLabel } from './constants';
// Builds the monthly activity report (dashboard, day by day, weeks, topics, calendar, log)
// from the month's entries. Every figure is "Time To minus Time From" of each entry.
import { entrySummary } from './entry';
import { formatDate, parseISODate, toISODate } from './format';

/** Report series. Each activity type maps to one. Others has its own column, as in the reports. */
export const REPORT_GROUPS = [
  { key: 'class', label: 'Class', color: '#2b78d6' },
  { key: 'seminar', label: 'Seminar / Work Shop', color: '#e8663d' },
  { key: 'preparation', label: 'Course Preparation / Learning', color: '#e9a20a' },
  { key: 'selfLearning', label: 'Self Learning / Sharing', color: '#06b6d4' }, // v87: counted apart from Course Preparation
  { key: 'marketing', label: 'Marketing Support', color: '#8a5cd0' },
  { key: 'support', label: 'Database, Software & Travel', color: '#1f9d77' },
  { key: 'others', label: 'Others', color: '#8a93a6' },
];
export const GROUP_LABEL = Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, g.label]));

export function groupOf(type) {
  if (type === 'class' || type === 'seminar' || type === 'marketing' || type === 'others' || type === 'selfLearning') return type;
  if (type === 'complaint') return 'others'; // v108: counted with Others (not performance)
  if (type === 'learning') return 'preparation';
  return 'support'; // database, travelling, software, systemFault
}

/** What the entry was about, used for "Where the time went". */
export function topicOf(e, courses = []) {
  const d = e.details || {};
  const course = (id) => {
    const c = courses.find((x) => x.id === id);
    return c ? `${c.id} – ${c.name}` : id;
  };
  switch (e.activityType) {
    case 'class':
      return d.courseId ? `${course(d.courseId)} classes` : 'Classes';
    case 'learning':
      return d.courseId ? `${course(d.courseId)} – ${d.materialType || 'Course preparation'}` : d.materialType || 'Course preparation';
    case 'selfLearning':
      return d.courseId ? `${course(d.courseId)} – ${d.learningType || 'Self learning'}` : d.learningType || 'Self learning';
    case 'seminar':
      return `${d.seminarType || 'Seminar'}${d.collegeName ? ` – ${d.collegeName}` : ''}`;
    case 'marketing':
      return d.marketingType === 'DataBase Creation/Download' ? 'Database creation / download' : `Marketing – ${d.marketingType || 'General'}`;
    case 'database':
      return 'Database creation / download';
    case 'travelling':
      return 'Travelling';
    case 'software':
    case 'systemFault':
      return 'Software & system support';
    case 'complaint':
      return d.issueName ? `Complaint – ${d.issueName}` : 'Raise Complaint';
    case 'others':
      return d.heading ? `Others – ${d.heading === 'Others' && d.otherHeading ? d.otherHeading : d.heading}` : 'Others';
    default:
      return 'Other';
  }
}

const zero = () => Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, 0]));
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function buildMonthlyReport(rows, month, courses = []) {
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const today = toISODate();

  // Calendar days of the month.
  const days = [];
  for (let d = 1; d <= lastDay; d += 1) {
    const date = new Date(y, m - 1, d);
    const iso = toISODate(date);
    days.push({ date: iso, day: d, dow: date.getDay(), dayName: DAY_SHORT[date.getDay()], label: `${DAY_SHORT[date.getDay()]} ${d}`, byGroup: zero(), minutes: 0, entries: [], first: '', last: '', future: iso > today });
  }
  // Weeks run Monday to Sunday, cut at the month ends.
  let week = 1;
  days.forEach((d, i) => {
    if (i > 0 && d.dow === 1) week += 1;
    d.week = week;
  });

  const byGroup = zero();
  const groupDays = Object.fromEntries(REPORT_GROUPS.map((g) => [g.key, new Set()]));
  const topics = {};
  const sorted = [...rows].sort((a, b) => (a.activityDate + a.timeFrom).localeCompare(b.activityDate + b.timeFrom));
  sorted.forEach((e) => {
    const day = days.find((d) => d.date === e.activityDate);
    if (!day) return;
    const g = groupOf(e.activityType);
    day.byGroup[g] += e.minutes;
    day.minutes += e.minutes;
    day.entries.push(e);
    if (!day.first || e.timeFrom < day.first) day.first = e.timeFrom;
    if (!day.last || e.timeTo > day.last) day.last = e.timeTo;
    byGroup[g] += e.minutes;
    groupDays[g].add(e.activityDate);
    const t = topicOf(e, courses);
    topics[t] = topics[t] || { topic: t, entries: 0, minutes: 0, byGroup: zero(), notes: new Set() };
    topics[t].entries += 1;
    topics[t].minutes += e.minutes;
    topics[t].byGroup[g] += e.minutes;
    const s = entrySummary(e);
    if (s && topics[t].notes.size < 3) topics[t].notes.add(s);
  });

  const total = sorted.reduce((s, e) => s + e.minutes, 0);
  const worked = days.filter((d) => d.entries.length > 0); // v118: one rule with dayCounts()
  const longest = worked.reduce((best, d) => (!best || d.minutes > best.minutes ? d : best), null);

  const weeks = [];
  days.forEach((d) => {
    let w = weeks[d.week - 1];
    if (!w) {
      w = { week: d.week, label: `Week ${d.week}`, from: d.day, to: d.day, days: 0, minutes: 0, byGroup: zero() };
      weeks.push(w);
    }
    w.to = d.day;
    if (d.entries.length) w.days += 1;
    w.minutes += d.minutes;
    REPORT_GROUPS.forEach((g) => (w.byGroup[g.key] += d.byGroup[g.key]));
  });

  const typeMin = (t) => sorted.filter((e) => e.activityType === t).reduce((s, e) => s + (e.minutes || 0), 0);
  const sessions = sorted.filter((e) => e.activityType === 'class' || e.activityType === 'seminar');
  const kpi = {
    total,
    workingDays: worked.length, // v118: days with at least one entry (same as the Day by day chart)
    calendarDays: lastDay,
    averageDay: worked.length ? Math.round(total / worked.length) : 0, // total ÷ working days
    longest,
    classSeminar: byGroup.class + byGroup.seminar,
    classMinutes: byGroup.class, // v110: Class alone (Seminar / Work Shop is its own card)
    seminarMinutes: byGroup.seminar,
    preparation: byGroup.preparation,
    others: byGroup.others,
    // v110: performance = class + seminar + course preparation + self learning + faculty development (nothing else)
    performance: ['class', 'seminar', 'selfLearning', 'learning', 'facultyDevelopment'].reduce((s, t) => s + typeMin(t), 0),
    selfLearning: typeMin('selfLearning'),
    facultyDevelopment: typeMin('facultyDevelopment'),
    classes: sorted.filter((e) => e.activityType === 'class').length,
    seminars: sorted.filter((e) => e.activityType === 'seminar').length,
    sessions: sessions.length,
    entries: sorted.length,
  };

  return {
    month,
    monthName: new Date(y, m - 1, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' }),
    days,
    weeks,
    groups: REPORT_GROUPS.map((g) => ({ ...g, minutes: byGroup[g.key], days: groupDays[g.key].size, share: total ? byGroup[g.key] / total : 0 })),
    topics: Object.values(topics)
      .map((t) => ({ ...t, notes: [...t.notes].join('; '), share: total ? t.minutes / total : 0 }))
      .sort((a, b) => b.minutes - a.minutes),
    log: sorted,
    issues: issuesOf(sorted),
    kpi,
  };
}

/**
 * v118: "Working days" = every calendar day with at least one daily entry, exactly the columns of the
 * "Day by day" chart. Sundays, holidays, leave or week-off days count too when an entry was saved on them.
 * "Present" (biometric section) = those days plus days the biometric file marks O (on duty) without an entry.
 * Holiday (H) / Leave (L) count only days with no entry, so a worked holiday is never counted twice.
 * H = holidays, L = leave / week off days.
 */
export function dayCounts(days, attendance = {}, bioRows = []) {
  const bio = Object.fromEntries((bioRows || []).map((r) => [r.date, r]));
  let working = 0, present = 0, holidays = 0, leave = 0;
  days.forEach((d) => {
    if (d.entries.length > 0) { working += 1; present += 1; return; }
    const marks = [bio[d.date]?.mark, attendance[d.date]?.mark];
    if (bio[d.date]?.status === 'Holiday (H)' || marks.includes('H')) { holidays += 1; return; }
    if (marks.some((m) => ['W', 'X', 'C', 'E'].includes(m))) { leave += 1; return; }
    if (marks.includes('O')) present += 1;
  });
  return { workingDays: working, present, holidayDays: holidays, leaveDays: leave };
}

/** Issues faced ("Issue faced? Yes" on any activity), longest first; over1h marks those over 1 hour. */
export const ISSUE_LIMIT_MINUTES = 60;
export function issuesOf(rows) {
  return rows
    .filter((e) => e.details?.issueFaced === 'Yes')
    .map((e) => {
      const d = e.details || {};
      const minutes = Number(d.issueMinutes) || 0;
      return {
        id: e.id, activityDate: e.activityDate, timeFrom: e.timeFrom, timeTo: e.timeTo, facultyIn: e.facultyIn, activityType: e.activityType,
        place: e.outstation?.collegeName || d.collegeName || facultyInLabel(e.facultyIn),
        course: [d.courseId, d.batchNo].filter(Boolean).join(' / '), type: d.issueType || '', details: d.issueDetails || '', minutes, over1h: minutes > ISSUE_LIMIT_MINUTES,
      };
    })
    .sort((a, b) => b.minutes - a.minutes || a.activityDate.localeCompare(b.activityDate));
}

/** "235h 08m" */
export const hm = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
/** "7:05" */
export const hmm = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const pct = (x) => `${(x * 100).toFixed(1)}%`;
export const hours1 = (min) => +(min / 60).toFixed(1);
/** Signed difference in minutes as "+12m" / "-1h 05m"; '-' when unknown. */
export const signedHm = (min) => {
  if (min === null || min === undefined) return '-';
  if (min === 0) return '0m';
  const a = Math.abs(min);
  return `${min > 0 ? '+' : '-'}${a >= 60 ? `${Math.floor(a / 60)}h ${String(a % 60).padStart(2, '0')}m` : `${a}m`}`;
};
export const dateLabel = (iso) => formatDate(iso); // DD/MM/YYYY
