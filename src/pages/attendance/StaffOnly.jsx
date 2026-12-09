import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import { useAuth } from '../../context/AuthContext';

export const ATTENDANCE_ROLES = ['HR', 'MIS', 'ADMIN', 'MANAGER'];

/** Attendance pages: HR, Admin and the CEO & MD only. */
export default function StaffOnly({ title, children }) {
  const { user } = useAuth();
  if (!ATTENDANCE_ROLES.includes(user?.role)) {
    return (
      <>
        <PageHeader title={title} />
        <Card><p className="text-sm text-ink-600">Access restricted. Only HR, Admin and CEO & MD can open Attendance.</p></Card>
      </>
    );
  }
  return children;
}
