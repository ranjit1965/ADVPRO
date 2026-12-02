import { useMemo, useState } from 'react';
import { Award, Pencil, Plus, Trash2 } from 'lucide-react';
import * as api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import DatePicker from '../../components/ui/DatePicker';
import Modal from '../../components/ui/Modal';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useLookups } from '../../context/LookupsContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../hooks/useAsync';
import { formatDate } from '../../utils/format';

const STATUS = ['Current', 'Non-current'];
const ITEM = { certificationId: '', name: '', status: '', issueDate: '', expiryDate: '' };
const BLANK = { facultyId: '', count: '1', items: [{ ...ITEM }] };
const MAX_COUNT = 20;

/**
 * External Faculty › External Certifications (v60, v67): pick the faculty, enter how many certifications to add, and that
 * many boxes appear, each with Certification ID, Certification Name, Certificate completed date and Expiry date.
 * Status stays Current or Non-current (left empty: Current until the expiry date passes).
 * HR, MIS, Admin and the Super Admin add and edit; MIS, Admin and the Super Admin delete.
 */
export default function ExternalCertifications() {
  const { user } = useAuth();
  const { lookups } = useLookups();
  const toast = useToast();
  const confirm = useConfirm();
  const canDelete = ['MIS', 'ADMIN', 'MANAGER'].includes(user.role);
  const [facultyId, setFacultyId] = useState('');
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.getExternalCerts(facultyId), [facultyId]);
  const [form, setForm] = useState(null);
  const [openIds, setOpenIds] = useState({});
  const [saving, setSaving] = useState(false);
  const faculties = useMemo(() => (lookups?.externalFaculties || []).map((f) => ({ value: f.value, label: `${f.label} (${f.value})` })), [lookups]);
  const rows = (data || []).filter((c) => !status || c.status === status);
  const groups = useMemo(() => {
    const m = new Map();
    rows.forEach((c) => { if (!m.has(c.facultyId)) m.set(c.facultyId, { facultyId: c.facultyId, facultyName: c.facultyName, items: [] }); m.get(c.facultyId).items.push(c); });
    return [...m.values()].sort((a, b) => (a.facultyName || '').localeCompare(b.facultyName || ''));
  }, [rows]);

  const save = async () => {
    if (!form.facultyId) return toast.error('Choose the external faculty.');
    const items = form.id ? [form] : form.items;
    if (!items.length) return toast.error('Enter how many certifications to add.');
    for (const [i, it] of items.entries()) {
      if (it.issueDate && it.expiryDate && it.expiryDate < it.issueDate) return toast.error(`${form.id ? '' : `Certification ${i + 1}: `}Expiry date must be after the completed date.`);
    }
    setSaving(true);
    try {
      for (const it of items) {
        await api.saveExternalCert({ ...(form.id ? { id: form.id } : {}), facultyId: form.facultyId, certificationId: it.certificationId || '', name: it.name || '', status: it.status || '', issueDate: it.issueDate || null, expiryDate: it.expiryDate || null });
      }
      toast.success(form.id ? 'Certification updated.' : `${items.length} certification${items.length === 1 ? '' : 's'} added.`);
      setForm(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };
  const remove = async (c) => {
    if (!(await confirm({ title: 'Delete certification', message: `Delete ${c.name || c.certificationId || c.id} of ${c.facultyName}?`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.deleteExternalCert(c.id);
      toast.success('Deleted.');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setCount = (v) => {
    const n = Math.min(MAX_COUNT, Number(v.replace(/\D/g, '')) || 0);
    setForm((f) => ({ ...f, count: n ? String(n) : '', items: Array.from({ length: n }, (_, i) => f.items[i] || { ...ITEM }) }));
  };
  const setItem = (i, k, v) => setForm((f) => ({ ...f, items: f.items.map((it, x) => (x === i ? { ...it, [k]: v } : it)) }));

  return (
    <>
      <PageHeader
        title="External Certifications"
        breadcrumb={[{ label: 'Master', to: '/master' }, { label: 'External Faculty', to: '/master/externalFaculty' }, { label: 'External Certifications' }]}
        description="Certifications of the external faculty, current or non-current. They show in Open and in the monthly report (whole record)."
        actions={<Button icon={Plus} onClick={() => setForm({ ...BLANK, facultyId, items: [{ ...ITEM }] })}>Add certification</Button>}
      />
      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-ink-100 p-4">
          <Select label="External faculty" searchable className="w-72" placeholder="All" options={faculties} value={facultyId} onChange={(e) => setFacultyId(e.target.value)} />
          <Select label="Status" sort={false} className="w-44" placeholder="All" options={STATUS} value={status} onChange={(e) => setStatus(e.target.value)} />
        </div>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <p className="p-5 text-sm text-ink-500">Loading…</p>
        ) : !rows.length ? (
          <EmptyState icon={Award} title="No certifications" message="Use Add certification to record one." />
        ) : (
          <div className="divide-y divide-ink-100">
            {groups.map((g) => {
              const isOpen = !!openIds[g.facultyId];
              return (
                <div key={g.facultyId}>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium text-ink-900">{g.facultyName}</p>
                      <p className="text-xs text-ink-500">{g.items.length} certification{g.items.length === 1 ? '' : 's'}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setOpenIds((o) => ({ ...o, [g.facultyId]: !o[g.facultyId] }))}>{isOpen ? 'Close' : 'Open'}</Button>
                  </div>
                  {isOpen && (
                    <div className="overflow-x-auto bg-ink-50/50 px-4 pb-3">
                      <table className="w-full min-w-[800px] text-left text-[13px]">
                        <thead className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                          <tr>
                            <th className="px-3 py-2">Certification</th>
                            <th className="px-3 py-2">Certification ID</th>
                            <th className="px-3 py-2">Completed</th>
                            <th className="px-3 py-2">Expiry</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2 text-right">Edit / Delete</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.items.map((c) => (
                            <tr key={c.id} className="border-t border-ink-100">
                              <td className="px-3 py-2">{c.name || '–'}</td>
                              <td className="px-3 py-2">{c.certificationId || '–'}</td>
                              <td className="px-3 py-2 whitespace-nowrap">{c.issueDate ? formatDate(c.issueDate) : '–'}</td>
                              <td className="px-3 py-2 whitespace-nowrap">{c.expiryDate ? formatDate(c.expiryDate) : '–'}</td>
                              <td className="px-3 py-2">
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.status === 'Current' ? 'bg-success-50 text-success-700' : 'bg-ink-100 text-ink-600'}`}>{c.status}</span>
                                {c.statusAuto && <div className="text-[11px] text-ink-400">by expiry date</div>}
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex justify-end gap-1">
                                  <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setForm({ id: c.id, facultyId: c.facultyId, certificationId: c.certificationId || '', name: c.name || '', issueDate: c.issueDate || '', expiryDate: c.expiryDate || '', status: c.statusAuto ? '' : c.status })}>Edit</Button>
                                  {canDelete && <Button size="sm" variant="ghost" icon={Trash2} className="hover:!bg-danger-50 hover:!text-danger-600" onClick={() => remove(c)}>Delete</Button>}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit certification' : 'Add certification'}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="External faculty" required searchable options={faculties} value={form.facultyId} onChange={(e) => set('facultyId', e.target.value)} />
            {!form.id && <Input label="How many certifications" required inputMode="numeric" maxLength={2} value={form.count} onChange={(e) => setCount(e.target.value)} hint={`Number, up to ${MAX_COUNT}. That many boxes appear below.`} />}
            {(form.id ? [form] : form.items).map((it, i) => (
              <fieldset key={i} className="grid grid-cols-1 gap-4 rounded-lg border border-ink-200 p-3 sm:col-span-2 sm:grid-cols-2">
                {!form.id && <legend className="px-1 text-[13px] font-semibold text-ink-700">Certification {i + 1}</legend>}
                <Input label="Certification ID" maxLength={80} value={it.certificationId} onChange={(e) => (form.id ? set('certificationId', e.target.value) : setItem(i, 'certificationId', e.target.value))} />
                <Input label="Certification Name" maxLength={200} value={it.name} onChange={(e) => (form.id ? set('name', e.target.value) : setItem(i, 'name', e.target.value))} />
                <DatePicker label="Certificate completed date" value={it.issueDate || ''} onChange={(e) => (form.id ? set('issueDate', e.target.value) : setItem(i, 'issueDate', e.target.value))} />
                <DatePicker label="Expiry date" value={it.expiryDate || ''} min={it.issueDate || undefined} onChange={(e) => (form.id ? set('expiryDate', e.target.value) : setItem(i, 'expiryDate', e.target.value))} />
                <Select label="Status" sort={false} placeholder="By expiry date" options={STATUS} value={it.status} onChange={(e) => (form.id ? set('status', e.target.value) : setItem(i, 'status', e.target.value))} hint="Empty: Current until the expiry date" />
              </fieldset>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
