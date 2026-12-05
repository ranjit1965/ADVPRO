import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { LookupsProvider } from './context/LookupsContext';
import AppLayout from './layouts/AppLayout';
import { PageLoader } from './components/ui/Loading';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import DailyEntry from './pages/DailyEntry';
import EntryHistory from './pages/EntryHistory';
import EntryDetails from './pages/EntryDetails';
import DailyActivityPrint from './pages/DailyActivityPrint';
import Reports from './pages/Reports';
import StudentsMarkEntry from './pages/StudentsMarkEntry';
import Settings from './pages/Settings';
import ManagerSetup from './pages/ManagerSetup';
import Users from './pages/Users';
import Master from './pages/Master';
import MasterHome from './pages/master/MasterHome';
import MasterList from './pages/master/MasterList';
import Biometric from './pages/master/Biometric';
import BatchImport from './pages/master/BatchImport';
import ExternalFacultyReport from './pages/master/ExternalFacultyReport';
import ExternalCertifications from './pages/master/ExternalCertifications';
import IncentiveAmount from './pages/mis/IncentiveAmount';
import FacultyReferrals from './pages/mis/FacultyReferrals';
import DataUpload from './pages/admin/DataUpload';
import YearlyHolidays from './pages/admin/YearlyHolidays';
import HrPolicy from './pages/hr/HrPolicy';
import IncentiveInfoPage from './pages/hr/IncentiveInfoPage';
import HalfyearlyReport from './pages/hr/HalfyearlyReport';
import CertificationStatus from './pages/hr/CertificationStatus';
import NotFound from './pages/NotFound';
import RoleAccess from './pages/master/RoleAccess';
import DeletedEmployees from './pages/master/DeletedEmployees';
import InactiveEmployees from './pages/master/InactiveEmployees';
import RelievedEmployees from './pages/master/RelievedEmployees';
import DropdownValues from './pages/master/DropdownValues';
import AttendanceEntry from './pages/attendance/AttendanceEntry';
import AttendancePrint from './pages/attendance/AttendancePrint';
import TimeSheet from './pages/attendance/TimeSheet';
import { hasSection, sectionForPath } from './utils/permissions';

function RequireAuth({ children }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <PageLoader label="Checking session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  // A menu the Super Admin turned off for this role (Master › Role Access) cannot be opened by its address either.
  const section = sectionForPath(location.pathname);
  if (section && ![].concat(section).some((s) => hasSection(user, s))) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/setup-manager" element={<ManagerSetup />} />
            <Route
              element={
                <RequireAuth>
                  <LookupsProvider>
                    <AppLayout />
                  </LookupsProvider>
                </RequireAuth>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="faculty/daily-activity/entry" element={<DailyEntry />} />
              <Route path="faculty/daily-activity/entry/:id" element={<DailyEntry />} />
              <Route path="faculty/daily-activity/history" element={<EntryHistory />} />
              <Route path="faculty/daily-activity/print" element={<DailyActivityPrint />} />
              <Route path="entries/:id" element={<EntryDetails />} />
              <Route path="faculty/students-mark-entry" element={<StudentsMarkEntry />} />
              <Route path="faculty/reports/:type" element={<Reports />} />
              <Route path="faculty/others" element={<Navigate to="/faculty/daily-activity/entry?type=others" replace />} />
              <Route path="master" element={<MasterHome />} />
              <Route path="master/courses" element={<Master />} />
              <Route path="master/employees" element={<Users />} />
              <Route path="master/biometric" element={<Biometric />} />
              <Route path="master/batch-import" element={<BatchImport />} />
              <Route path="master/role-access" element={<RoleAccess />} />
              <Route path="master/dropdown-values" element={<DropdownValues />} />
              <Route path="master/inactive-employees" element={<InactiveEmployees />} />
              <Route path="master/relieved-employees" element={<RelievedEmployees />} />
              <Route path="master/deleted-employees" element={<DeletedEmployees />} />
              <Route path="master/deleted-employees/:userId" element={<DeletedEmployees />} />
              <Route path="master/external-faculty-report" element={<ExternalFacultyReport />} />
              <Route path="master/external-certifications" element={<ExternalCertifications />} />
              <Route path="mis/incentive-amount" element={<IncentiveAmount />} />
              <Route path="mis/faculty-referrals" element={<FacultyReferrals />} />
              <Route path="master/:key" element={<MasterList />} />
              <Route path="admin/data-upload" element={<DataUpload />} />
              <Route path="admin/yearly-holidays" element={<YearlyHolidays />} />
              <Route path="hr-report" element={<Navigate to="/hr-report/policy" replace />} />
              <Route path="hr-report/policy" element={<HrPolicy />} />
              <Route path="hr-report/incentive-info" element={<IncentiveInfoPage />} />
              <Route path="hr-report/halfyearly" element={<HalfyearlyReport />} />
              <Route path="hr-report/certification-status" element={<CertificationStatus />} />
              <Route path="attendance" element={<Navigate to="/attendance/staff/entry" replace />} />
              <Route path="attendance/staff/entry" element={<AttendanceEntry />} />
              <Route path="attendance/staff/print" element={<AttendancePrint />} />
              <Route path="attendance/staff/time-sheet" element={<TimeSheet />} />
              <Route path="users" element={<Navigate to="/master/employees" replace />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
