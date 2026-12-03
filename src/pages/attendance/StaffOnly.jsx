import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import { useAuth } from '../../context/AuthContext';
import { isStaff } from '../../utils/permissions';

export const ATTENDANCE_ROLES = ['HR', 'MIS', 'ADMIN', 'MANAGER'];

/** Attendance pages: HR, Admin and the Super Admin only. */
export default function StaffOnly({ title, children }) {
  const { user } = useAuth();
  if (!isStaff(user)) {
    return (
      <>
        <PageHeader title={title} />
        <Card><p className="text-sm text-ink-600">Access restricted. Your role does not have the Admin, HR or MIS menu.</p></Card>
      </>
    );
  }
  return children;
}
