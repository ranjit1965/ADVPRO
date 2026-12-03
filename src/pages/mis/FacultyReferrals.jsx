import { useMemo, useState } from 'react';
import { BadgeCheck, Trash2, UserPlus } from 'lucide-react';
import * as api from '../../services/api';
import { hasSection } from '../../utils/permissions';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../hooks/useAsync';
import { formatDate } from '../../utils/format';

const VERIFY_ROLES = ['MIS', 'ADMIN', 'MANAGER'];
const STATUS = ['Waiting', 'Verified'];

/**
 * MIS › Incentive › Faculty Referrals (v66): students referred by the faculty (name and phone, entered on their
 * dashboard). MIS, Admin and the Super Admin click the green tick to verify; verified students count in the
 * faculty's dashboard. HR only views.
 */
export default function FacultyReferrals() {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const canVerify = (hasSection(user, 'mis') || hasSection(user, 'admin'));
  const { data, loading, error, reload } = useAsync(() => api.getReferrals({}), []);
  const [status, setStatus] = useState('');
  const [faculty, setFaculty] = useState('');
  const [busy, setBusy] = useState('');
  const people = useMemo(() => [...new Map((data || []).map((r) => [r.facultyCode, r.facultyName])).entries()].map(([value, label]) => ({ value, label: `${label} (${value})` })), [data]);
  const rows = (data || []).filter((r) => (!faculty || r.facultyCode === faculty) && (!status || (status === 'Verified') === !!r.verified));

  const toggle = async (r) => {
    setBusy(r.id);
    try {
      await api.verifyReferral(r.id, !r.verified);
      toast.success(r.verified ? 'Verification removed.' : `${r.studentName} verified.`);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete record', message: `Delete the referred student ${r.studentName} of ${r.facultyName}? A verified student is then no longer counted.`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.deleteReferral(r.id);
      toast.success('Deleted.');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <>
      <PageHeader title="Faculty Referrals" breadcrumb={[{ label: 'MIS' }, { label: 'Incentive' }, { label: 'Faculty Referrals' }]} description="Students referred by the faculty. Click Verify (green tick); verified students count in the faculty dashboard, where the record shows for 1 hour." />
      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-ink-100 p-4">
          <Select label="Faculty" searchable className="w-72" placeholder="All" options={people} value={faculty} onChange={(e) => setFaculty(e.target.value)} />
          <Select label="Status" sort={false} className="w-44" placeholder="All" options={STATUS} value={status} onChange={(e) => setStatus(e.target.value)} />
          <p className="ml-auto pb-2 text-[13px] text-ink-600">{rows.length} student(s) · {rows.filter((r) => r.verified).length} verified</p>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <p className="p-5 text-sm text-ink-500">Loading…</p>
        ) : !rows.length ? (
          <EmptyState icon={UserPlus} title="No referred students" message="They appear here when a faculty saves a student in their dashboard." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-3 py-2.5">Faculty</th>
                  <th className="px-3 py-2.5">Student name</th>
                  <th className="px-3 py-2.5">Phone</th>
                  <th className="px-3 py-2.5">Referred on</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Verify / Delete</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-ink-100">
                    <td className="px-3 py-2 font-medium text-ink-900">{r.facultyName}<div className="text-xs font-normal text-ink-500">{r.facultyCode}</div></td>
                    <td className="px-3 py-2">{r.studentName}</td>
                    <td className="px-3 py-2 tabular-nums">{r.phone}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.createdAt?.slice(0, 10))}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.verified ? 'bg-success-50 text-success-700' : 'bg-ink-100 text-ink-600'}`}>{r.verified ? `Verified${r.verifiedBy ? ` by ${r.verifiedBy}` : ''}` : 'Waiting'}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {canVerify && (
                        <div className="flex justify-end gap-1">
                        <Button size="sm" variant={r.verified ? 'secondary' : 'ghost'} icon={BadgeCheck} loading={busy === r.id} className={r.verified ? '' : 'text-success-700 hover:!bg-success-50'} onClick={() => toggle(r)} title={r.verified ? 'Click to remove verification' : 'Verify'} aria-label={`Verify ${r.studentName}`}>
                          {r.verified ? 'Verified' : 'Verify'}
                        </Button>
                        <Button size="sm" variant="ghost" icon={Trash2} className="hover:!bg-danger-50 hover:!text-danger-600" onClick={() => remove(r)}>Delete</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
