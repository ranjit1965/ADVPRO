import {
  LayoutDashboard,
  Database,
  BarChart3,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  LifeBuoy,
  MonitorSmartphone,
  FileBarChart,
  Settings,
  LogOut,
} from 'lucide-react';
import { MASTER_MENU } from './masterMenu';

/**
 * Sidebar navigation: Dashboard, Master, then the department menus in the agreed
 * order (Faculty, Lab Support, MIS, Digital Marketing, Admin, Marketing, HR).
 * `restricted: true` items were greyed out for the FACULTY role in the legacy app
 * and stay visible-but-locked here; the backend will decide this per role later.
 */
const ADMIN_PAGES = [
  // v61: Data Upload, Batch and Batch Import: Admin and Super Admin only (not in the HR / MIS menus)
  { key: 'data-upload', label: 'Data Upload', to: '/admin/data-upload', notMis: true },
  { key: 'admin-employees', label: 'Employees', to: '/master/employees' },
  { key: 'admin-inactive-employees', label: 'Inactive Employees', to: '/master/inactive-employees' },
  { key: 'admin-batch', label: 'Batch', to: '/master/batches', notMis: true },
  { key: 'admin-batch-import', label: 'Batch Import', to: '/master/batch-import', notMis: true },
  {
    key: 'admin-external-faculty',
    label: 'External Faculty',
    children: [
      { key: 'ext-add', label: 'Add External Faculty', to: '/master/externalFaculty' },
      { key: 'ext-report', label: 'External Faculty Monthly Report', to: '/master/external-faculty-report' },
      { key: 'ext-certs', label: 'External Certifications', to: '/master/external-certifications' },
    ],
  },
  { key: 'admin-course', label: 'Course', to: '/master/courses' },
  { key: 'admin-biometric', label: 'Biometric', to: '/master/biometric' },
  { key: 'admin-dropdown-values', label: 'Dropdown Values', to: '/master/dropdown-values' },
];
// v71: not in the MIS menu
const MIS_HIDDEN = ['admin-inactive-employees', 'admin-biometric', 'admin-dropdown-values'];
// v60: Attendance is inside the Admin and HR menus (no longer its own menu on the left).
const ATTENDANCE_GROUP = (prefix) => ({
  key: `${prefix}-attendance`,
  label: 'Attendance',
  children: [
    { key: `${prefix}-attendance-entry`, label: 'Daily Entry Submission', to: '/attendance/staff/entry' },
    { key: `${prefix}-attendance-print`, label: 'Print', to: '/attendance/staff/print' },
    { key: `${prefix}-attendance-timesheet`, label: 'Time Sheet', to: '/attendance/staff/time-sheet' },
  ],
});

export const NAVIGATION = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/' },
  {
    key: 'master',
    label: 'Master',
    icon: Database,
    section: 'master',
    children: MASTER_MENU.map((m) => ({ key: `master-${m.key}`, label: m.label, to: m.to, roles: m.roles?.length === 1 ? m.roles : undefined })), // v80: only Super Admin pages keep a role limit
  },
  // Department menus in the agreed order: Faculty, Lab Support, MIS, Digital Marketing, Admin, Marketing, HR.
  {
    key: 'faculty',
    label: 'Faculty',
    icon: GraduationCap,
    section: 'faculty',
    children: [
      {
        key: 'daily-activity',
        label: 'Daily Activity',
        children: [
          { key: 'entry', label: 'Entry', to: '/faculty/daily-activity/entry', notStaff: true }, // staff roles (Master / Admin / HR / MIS menus) only view
          { key: 'history', label: 'My Entries', to: '/faculty/daily-activity/history', notStaff: true },
          { key: 'history-all', label: 'Faculty Entries', to: '/faculty/daily-activity/history', staff: true },
          { key: 'print', label: 'Print', to: '/faculty/daily-activity/print' },
        ],
      },
      { key: 'students-mark-entry', label: 'Students Mark Entry', to: '/faculty/students-mark-entry' },
      { key: 'others', label: 'Others', to: '/faculty/daily-activity/entry?type=others', notStaff: true },
      { key: 'monthly-report', label: 'Monthly Report', to: '/faculty/reports/monthly' },
      { key: 'monthly-working-hrs-report', label: 'Monthly Working Hrs Report', to: '/faculty/reports/working-hours', staff: true },
    ],
  },
  { key: 'lab-support', label: 'Lab Support', icon: LifeBuoy, restricted: true, section: 'labSupport' },
  // v60: the MIS role (and the Super Admin) open the MIS menu: every HR page except the Halfyearly Program
  // Report and its mails. For the other roles it stays a locked item.
  {
    key: 'mis',
    label: 'MIS',
    icon: BarChart3,
    section: 'mis',
    children: [
      { key: 'mis-hr-policy', label: 'HR Policy', to: '/hr-report/policy' },
      ...ADMIN_PAGES.filter((p) => !p.notMis && !MIS_HIDDEN.includes(p.key)).map((p) => ({ ...p, key: `mis-${p.key}` })),
      { key: 'mis-incentive', label: 'Incentive', children: [{ key: 'mis-incentive-amount', label: 'Incentive Amount', to: '/mis/incentive-amount' }, { key: 'mis-faculty-referrals', label: 'Faculty Referrals', to: '/mis/faculty-referrals' }] },
    ],
  },
  { key: 'digital-marketing', label: 'Digital Marketing', icon: MonitorSmartphone, restricted: true, section: 'digitalMarketing' },
  {
    key: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    section: 'admin',
    children: [...ADMIN_PAGES, ATTENDANCE_GROUP('admin')],
  },
  { key: 'marketing', label: 'Marketing', icon: Megaphone, restricted: true, section: 'marketing' },
  {
    key: 'hr-report',
    label: 'HR',
    icon: FileBarChart,
    section: 'hr',
    children: [
      { key: 'hr-policy', label: 'HR Policy', to: '/hr-report/policy' },
      { key: 'halfyearly', label: 'Halfyearly Program Report', to: '/hr-report/halfyearly' },
      { key: 'cert-status', label: 'Certification Mails', to: '/hr-report/certification-status' },
      // The Admin menu pages, also here for the HR and Admin roles.
      // Deleted Employees is left out of the HR menu: Super Admin only, in the Admin menu.
      // v79: every Admin page is in the HR menu too (Data Upload, Batch and Batch Import included, for HR)
      ...ADMIN_PAGES.map((p) => ({ ...p, key: `hr-${p.key}` })),
      ATTENDANCE_GROUP('hr'),
    ],
  },
];

export const FOOTER_NAVIGATION = [
  { key: 'settings', label: 'Settings', icon: Settings, to: '/settings' },
  { key: 'exit', label: 'Exit', icon: LogOut, action: 'logout' },
];
