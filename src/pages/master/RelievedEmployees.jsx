import { UserCheck, UserX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { isSuperAdmin, roleLabel, ROLES } from '../../utils/permissions';
import { formatDate, formatDateTime } from '../../utils/format';

/**
 * v95: employees who left the company (Employee Status = Relieved). They cannot sign in and are hidden from the
 * dropdowns; their records are kept. Only the Super Admin can change one back to Working (moves back to Employees).
 */
export default function RelievedEmployees() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(() => ([ROLES.ADMIN, ROLES.MANAGER].includes(user?.role) ? api.getRelievedUsers() : Promise.resolve([])), []);

  if (![ROLES.ADMIN, ROLES.MANAGER].includes(user?.role)) {
    return (
      <>
        <PageHeader title="Relieved Employees" />
        <Card><p className="text-sm text-ink-600">Only Admin and the Super Admin see this list.</p></Card>
      </>
    );
  }

  const activate = async (r) => {
    try {
      await api.updateUser(r.userId, { employeeStatus: 'Working' });
      toast.success(`${r.name} is Working again and is back in Employees.`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const columns = [
    { key: 'code', header: 'Short Name' },
    { key: 'employeeId', header: 'Employee ID', render: (r) => r.employeeId || '-' },
    { key: 'name', header: 'Name', render: (r) => <span className="font-medium text-ink-900">{r.name}</span> },
    { key: 'role', header: 'Role', render: (r) => roleLabel(r.role) },
    { key: 'relievingDate', header: 'DOR (date of relieving)', render: (r) => (r.relievingDate ? formatDate(r.relievingDate) : '-') },
    { key: 'relievedAt', header: 'Marked on', render: (r) => (r.relievedAt ? formatDateTime(r.relievedAt) : '-') },
    { key: 'relievedBy', header: 'Relieved by', render: (r) => r.relievedBy || '-' },
    isSuperAdmin(user) && {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => activate(r)}>Make Working</Button>,
    },
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Relieved Employees"
        breadcrumb={[{ label: 'Admin' }, { label: 'Relieved Employees' }]}
        description="Employees who left the company. They cannot sign in and are not in any dropdown; their records are kept. Only the Super Admin can change the status back to Working."
        actions={<Button variant="secondary" icon={UserCheck} onClick={() => navigate('/master/employees')}>Employees</Button>}
      />
      <Card>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !loading && !data?.length ? (
          <EmptyState icon={UserX} title="No relieved employees" message="Everyone is Working." />
        ) : (
          <DataTable columns={columns} rows={data || []} rowKey="userId" loading={loading} caption="Relieved employees" />
        )}
      </Card>
    </>
  );
}
