import { useEffect, useMemo, useState } from 'react';
import { BadgeIndianRupee, Leaf, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import * as api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import SearchableSelect from '../../components/ui/SearchableSelect';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useLookups } from '../../context/LookupsContext';
import IncentiveInfo from '../../components/incentive/IncentiveInfo';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../hooks/useAsync';
import { personLabel } from '../../utils/format';

const ROLES = ['MIS', 'HR', 'ADMIN', 'MANAGER'];
const LAB_SUPPORT = /lab\s*_?support/i;
const isIncentivePerson = (p) => p.role === 'FACULTY' || LAB_SUPPORT.test(p.role || '') || LAB_SUPPORT.test(p.roleLabel || '');
const NUMBER_FIELDS = [
  ['students', 'Total students'],
  ['wowFeedbacks', 'Total WoW Feedbacks'],
  ['referrals', 'No of referrals'],
  ['nextCertifications', 'Students Upgrade to Next certifications'],
  ['examBefore45', 'Exam completion (within 45 days)'],
];
/** Counted fields: count x rate (the rate is typed next to the count) = the line amount. */
const RATE_OF = { wowFeedbacks: 'rateWow', referrals: 'rateReferrals', nextCertifications: 'rateNext', examBefore45: 'rateExam' };
const RATE_KEYS = Object.values(RATE_OF);
const KINDS = ['Main', 'Support'];
/** v77: fixed values MIS keeps once; a new row starts from them (each can still be changed on the row). */
const FIXED = [
  ['rateWow', 'WoW each (₹)'],
  ['wowExtra', 'WoW extra (₹)'],
  ['rateReferrals', 'Referral each (₹)'],
  ['rateNext', 'Next cert. each (₹)'],
  ['rateExam', 'Exam each (₹)'],
  ['greenBatchValue', 'Green Batch (₹)'],
];
const thisMonth = () => new Date().toISOString().slice(0, 7);
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const greenOpen = (f) => Number(f.students) > 0 && Number(f.students) === Number(f.examBefore45);
const blank = (month) => ({ month, facultyCode: '', kind: 'Main', students: '', wowFeedbacks: '', referrals: '', nextCertifications: '', examBefore45: '', rateWow: '', rateReferrals: '', rateNext: '', rateExam: '', wowExtra: '', greenBatch: '', batchNo: '' });
const n = (v) => (v === '' || v == null ? 0 : Number(v));
const lineOf = (f, k) => n(f[k]) * n(f[RATE_OF[k]]) + (k === 'wowFeedbacks' ? n(f.wowExtra) : 0);
const totalOf = (f) => Object.keys(RATE_OF).reduce((s, k) => s + lineOf(f, k), 0) + (greenOpen(f) ? n(f.greenBatch) : 0);

/**
 * MIS › Incentive › Incentive Amount (v62): one row a month for each faculty / lab support person with No of
 * students, referrals, goto next certifications and exams completed before 45 days, the Amount, and Green Batch.
 * Green Batch opens only when Total students = Exam completion (it starts at the fixed Green Batch
 * value); otherwise only the Amount can be changed.
 */
export default function IncentiveAmount() {
  const { user } = useAuth();
  const { lookups } = useLookups();
  const toast = useToast();
  const confirm = useConfirm();
  const [month, setMonth] = useState(thisMonth());
  const { data, loading, error, reload } = useAsync(() => api.getIncentives(month), [month]);
  const cfg = useAsync(() => api.getIncentiveSettings(), []);
  const [fixed, setFixed] = useState({});
  useEffect(() => { if (cfg.data) setFixed(Object.fromEntries(FIXED.map(([k]) => [k, String(cfg.data[k] ?? 0)]))); }, [cfg.data]);
  const fixedChanged = cfg.data && FIXED.some(([k]) => String(cfg.data[k] ?? 0) !== String(fixed[k] ?? ''));
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const people = useMemo(() => (lookups?.employees || []).filter((p) => p.active !== false && isIncentivePerson(p)).map((p) => ({ value: p.code, label: personLabel(p) })), [lookups]);
  const batchOptions = useMemo(() => (lookups?.batches || []).map((b) => ({ value: b, label: b })), [lookups]);
  const canSetFixed = ['MIS', 'ADMIN', 'MANAGER'].includes(user.role);

  if (!ROLES.includes(user.role)) {
    return (
      <>
        <PageHeader title="Incentive Amount" />
        <Card><p className="text-sm text-ink-600">Only MIS, HR, Admin and the Super Admin open this page.</p></Card>
      </>
    );
  }

  const set = (k, v) =>
    setForm((f) => {
      const next = { ...f, [k]: v };
      const open = greenOpen(next);
      if (!open) next.greenBatch = ''; // closed: Green Batch is cleared, only the Amount can be changed
      else if (!greenOpen(f) && next.greenBatch === '') next.greenBatch = String(cfg.data?.greenBatchValue ?? ''); // just opened: the fixed value
      return next;
    });
  const num = (v) => (v === '' || v == null ? 0 : Number(v));

  const save = async () => {
    const e = {};
    if (!form.facultyCode) e.facultyCode = 'Choose the faculty';
    if (num(form.examBefore45) > num(form.students)) e.examBefore45 = 'More than Total students';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const body = { month: form.month, facultyCode: form.facultyCode, amount: 0, wowExtra: num(form.wowExtra), greenBatch: greenOpen(form) ? num(form.greenBatch) : 0 };
      body.kind = form.kind || 'Main';
      body.batchNo = form.batchNo || '';
      [...NUMBER_FIELDS.map(([k]) => k), ...RATE_KEYS].forEach((k) => (body[k] = num(form[k])));
      await api.saveIncentive(form.id, body);
      toast.success(form.id ? 'Incentive updated.' : 'Incentive added.');
      setForm(null);
      if (body.month !== month) setMonth(body.month);
      else reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };
  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete incentive', message: `Delete the incentive row of ${r.facultyName}?`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.deleteIncentive(r.id);
      toast.success('Deleted.');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const saveFixed = async () => {
    try {
      await api.saveIncentiveSettings(Object.fromEntries(FIXED.map(([k]) => [k, Number(fixed[k] || 0)])));
      toast.success('Fixed values saved.');
      cfg.reload();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const open = (r) => {
    setErrors({});
    setForm(r ? { ...r, kind: r.kind || 'Main', wowExtra: String((r.wowExtra || 0) + (r.amount || 0) || ''), ...Object.fromEntries([...NUMBER_FIELDS.map(([k]) => k), ...RATE_KEYS, 'greenBatch'].map((k) => [k, String(r[k] ?? '')])) } : { ...blank(month), ...Object.fromEntries(['rateWow', 'wowExtra', 'rateReferrals', 'rateNext', 'rateExam'].map((k) => [k, cfg.data?.[k] ? String(cfg.data[k]) : ''])) });
  };

  const rows = data || [];
  const total = rows.reduce((s, r) => s + (r.total || 0), 0);
  return (
    <>
      <PageHeader
        title="Incentive Amount"
        breadcrumb={[{ label: 'MIS' }, { label: 'Incentive' }, { label: 'Incentive Amount' }]}
        description="Incentive of each faculty and lab support person for the month. Green Batch opens only when Total students = Exam completion."
        actions={<Button icon={Plus} onClick={() => open(null)}>Add incentive</Button>}
      />
      <Card bodyClassName="p-0">
        <div className="space-y-3 border-b border-ink-100 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Input label="Month" type="month" className="w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            <p className="pb-2 text-[13px] text-ink-600">{rows.length} row(s) · Total <b className="text-ink-900">{rupees(total)}</b></p>
          </div>
          <fieldset className="rounded-lg border border-ink-200 p-3">
            <legend className="px-1 text-[12px] font-semibold text-ink-600">Fixed values (new rows start from these; each can be changed on the row. Green Batch opens only when Total students = Exam completion)</legend>
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 sm:grid-cols-3 xl:grid-cols-7">
              {FIXED.map(([k, l]) => (
                <Input key={k} label={l} className="min-w-0" inputMode="numeric" maxLength={8} disabled={!canSetFixed} value={fixed[k] ?? ''} onChange={(e) => setFixed((f) => ({ ...f, [k]: e.target.value.replace(/\D/g, '') }))} />
              ))}
              {canSetFixed && <Button variant="secondary" icon={Save} className="mb-5" disabled={!fixedChanged} onClick={saveFixed}>Save</Button>}
            </div>
          </fieldset>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <p className="p-5 text-sm text-ink-500">Loading…</p>
        ) : !rows.length ? (
          <EmptyState icon={BadgeIndianRupee} title="No incentives this month" message="Use Add incentive to enter the first one." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1350px] text-left text-[13px]">
              <thead className="bg-ink-50 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Faculty name</th>
                  <th className="px-3 py-2.5">Batch No</th>
                  {NUMBER_FIELDS.map(([k, l]) => <th key={k} className="px-3 py-2.5 text-right">{l}</th>)}
                  <th className="px-3 py-2.5 text-right">Green Batch</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">Edit / Delete</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-ink-100">
                    <td className="px-3 py-2 font-medium text-ink-900">{r.facultyName}<div className="text-xs font-normal text-ink-500">{r.facultyCode}</div></td>
                    <td className="px-3 py-2 text-ink-700">{r.batchNo || <span className="text-ink-400">–</span>}</td>
                    {NUMBER_FIELDS.map(([k]) => (
                      <td key={k} className="px-3 py-2 text-right tabular-nums">
                        {r[k] ?? 0}
                        {RATE_OF[k] && <div className="text-[11px] text-ink-500">× {rupees(r[RATE_OF[k]])}{k === 'wowFeedbacks' && r.wowExtra ? ` + ${rupees(r.wowExtra)}` : ''} = {rupees(r.lines?.[{ wowFeedbacks: 'wow', referrals: 'referrals', nextCertifications: 'next', examBefore45: 'exam' }[k]])}</div>}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right tabular-nums">{r.greenOpen ? <span className="font-medium text-success-700">{rupees(r.greenBatch)}</span> : <span className="text-ink-400">–</span>}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupees(r.total)}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" icon={Pencil} onClick={() => open(r)}>Edit</Button>
                        {user.role !== 'HR' && <Button size="sm" variant="ghost" icon={Trash2} className="hover:!bg-danger-50 hover:!text-danger-600" onClick={() => remove(r)}>Delete</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <IncentiveInfo canUpload />

      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit incentive' : 'Add incentive'}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect label="Faculty name" required match="contains" options={people} placeholder="Search faculty / lab support" value={form.facultyCode} onChange={(v) => set('facultyCode', v)} error={errors.facultyCode} />
            <Input label="Month" type="month" value={form.month} onChange={(e) => e.target.value && set('month', e.target.value)} />
            <SearchableSelect label="Batch No" match="contains" options={batchOptions} placeholder="Search batch no" value={form.batchNo || ''} onChange={(v) => set('batchNo', v)} />
            <div className="hidden sm:block" />
            {NUMBER_FIELDS.map(([k, l]) => (
              RATE_OF[k] ? (
                <div key={k} className="rounded-lg border border-ink-200 p-3 sm:col-span-2">
                  <p className="mb-2 text-[13px] font-semibold text-ink-800">{l}</p>
                  <div className="grid grid-cols-2 items-end gap-x-2 gap-y-3 sm:grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)_1rem_minmax(0,1fr)_minmax(0,6.5rem)]">
                    <Input label="Count" inputMode="numeric" maxLength={6} placeholder="0" value={form[k]} error={errors[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />
                    <span className="hidden pb-[1.6rem] text-center text-ink-500 sm:block">×</span>
                    <Input label="Amount each (₹)" inputMode="numeric" maxLength={7} placeholder="0" value={form[RATE_OF[k]]} onChange={(e) => set(RATE_OF[k], e.target.value.replace(/\D/g, ''))} />
                    {k === 'wowFeedbacks' ? (
                      <>
                        <span className="hidden pb-[1.6rem] text-center text-ink-500 sm:block">+</span>
                        <Input label="Extra amount (₹)" inputMode="numeric" maxLength={8} placeholder="0" value={form.wowExtra} onChange={(e) => set('wowExtra', e.target.value.replace(/\D/g, ''))} />
                      </>
                    ) : (
                      <span className="hidden sm:col-span-2 sm:block" />
                    )}
                    <p className="pb-[1.6rem] text-right text-[14px] font-semibold text-ink-900 tabular-nums sm:col-auto">= {rupees(lineOf(form, k))}</p>
                  </div>
                </div>
              ) : (
                <Input key={k} label={l} inputMode="numeric" maxLength={6} placeholder="0" value={form[k]} error={errors[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />
              )
            ))}
            <div>
              <Input
                label={<span className="inline-flex items-center gap-1"><Leaf className="size-3.5 text-success-600" aria-hidden /> Green Batch (₹)</span>}
                inputMode="numeric"
                maxLength={8}
                disabled={!greenOpen(form)}
                placeholder={greenOpen(form) ? '0' : 'Closed'}
                value={form.greenBatch}
                onChange={(e) => set('greenBatch', e.target.value.replace(/\D/g, ''))}
                hint={greenOpen(form) ? 'Open: Total students = Exam completion' : 'Opens only when Total students = Exam completion'}
              />
            </div>
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-[13px] font-semibold text-ink-900 sm:col-span-2">Total amount : {rupees(totalOf(form))}</p>
          </div>
        )}
      </Modal>
    </>
  );
}
