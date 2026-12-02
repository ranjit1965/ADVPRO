import { useCallback, useEffect, useState } from 'react';
import { BadgeIndianRupee, CalendarOff, Check, CheckCircle2, GraduationCap, RotateCcw, UserPlus, Users } from 'lucide-react';
import * as api from '../../services/api';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import EmptyState from '../ui/EmptyState';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatDate } from '../../utils/format';

export const CLAIM_STATUS_TONE = {
  Pending: 'bg-warning-50 text-warning-700',
  Approved: 'bg-success-50 text-success-700',
  Rejected: 'bg-danger-50 text-danger-700',
};
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

/** Small animated pop-up: "Your amount is claimed and the request is sent". */
function ClaimedPopup({ amount, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-ink-900/30 px-4" onClick={onClose} role="status">
      <div className="animate-toast-in flex w-full max-w-xs flex-col items-center rounded-2xl bg-white p-6 text-center shadow-pop">
        <span className="relative grid size-16 place-items-center rounded-full bg-success-50 text-success-600">
          <span className="absolute inset-0 animate-ping rounded-full bg-success-100" aria-hidden />
          <CheckCircle2 className="relative size-10" aria-hidden />
        </span>
        <p className="mt-3 text-lg font-semibold text-ink-900">Your amount is claimed</p>
        <p className="text-2xl font-bold text-success-700 tabular-nums">{rupees(amount)}</p>
        <p className="mt-1 text-[13px] text-ink-600">The request was sent to MIS and the Super Admin for approval.</p>
      </div>
    </div>
  );
}

/**
 * Faculty dashboard (v66): Incentive (Earned amount from what MIS saved, Claim amount up to the earned balance,
 * Claimed after MIS / Super Admin click Approved), Week off (available balance), Referred students (name + phone
 * for MIS to verify) and the counters, which HR / Admin / Super Admin can reset.
 */
export default function WeekOffIncentive({ code, own, data, loading, canReset, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [ledger, setLedger] = useState(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null);
  const [refs, setRefs] = useState(null);
  const [ref, setRef] = useState({ studentName: '', phone: '' });
  const [saving, setSaving] = useState(false);

  const reloadAll = useCallback(() => {
    api.getReferrals(own ? { mine: true } : { code }).then(setRefs).catch(() => setRefs([]));
    onChanged?.();
  }, [own, code, onChanged]);
  useEffect(() => {
    setRefs(null);
    api.getReferrals(own ? { mine: true } : { code }).then(setRefs).catch(() => setRefs([]));
  }, [own, code]);

  const led = data?.ledger;
  const counters = data?.counters;
  const wo = data?.weekOff;
  const claims = ledger?.claims;
  useEffect(() => {
    setLedger(null);
    fetchLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, data?.ledger?.claimed, data?.ledger?.earned]);
  function fetchLedger() {
    api.getIncentiveLedger(code).then(setLedger).catch(() => setLedger({ claims: [] }));
  }

  const claim = async () => {
    const n = Number(amount);
    const room = led?.available ?? 0;
    if (!n || n <= 0) return toast.error('Enter the amount to claim.');
    if (n > room) return toast.error(`You can claim at most ${rupees(room)}.`);
    setBusy(true);
    try {
      const r = await api.claimIncentive(n);
      setAmount('');
      setPopup(n);
      if (r.mail && r.mail !== 'sent') toast.warning(`Claim saved. Email: ${r.mail}`);
      fetchLedger();
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const saveRef = async () => {
    if (!ref.studentName.trim()) return toast.error('Enter the student name.');
    if (!/^\+?\d{10,15}$/.test(ref.phone.replace(/[\s-]/g, ''))) return toast.error('Enter a 10-digit phone number.');
    setSaving(true);
    try {
      await api.addReferral({ studentName: ref.studentName.trim(), phone: ref.phone.replace(/[\s-]/g, '') });
      setRef({ studentName: '', phone: '' });
      toast.success('Saved. MIS will verify the student.');
      reloadAll();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };
  const reset = async () => {
    if (!(await confirm({ title: 'Reset counts', message: 'Referred students, students trained and batches taken count from zero again for this person. Week off is not changed.', confirmLabel: 'Reset' }))) return;
    try {
      await api.resetCounters(code);
      toast.success('Counts reset.');
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const stat = (label, value, note, tone) => (
    <div className="rounded-lg border border-ink-200 px-3 py-2">
      <p className="text-[11px] font-semibold tracking-wide text-ink-500 uppercase">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${tone || 'text-ink-900'}`}>{loading ? '…' : value}</p>
      {note && <p className="text-[11px] text-ink-500">{note}</p>}
    </div>
  );

  return (
    <>
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={<span className="flex items-center gap-2"><BadgeIndianRupee className="size-5 text-brand-600" aria-hidden /> Incentive</span>}
          description="Earned is what MIS saved for you. Claim up to the earned amount; it moves to Claimed when MIS or the Super Admin approves."
        >
          <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stat('Earned amount', rupees(led?.balance), 'Available with MIS entry', 'text-success-700')}
            {stat('Waiting', rupees(led?.pending), 'Claimed, not approved yet')}
            {stat('Claimed', rupees(led?.claimed), 'Approved so far')}
            {stat('You can claim', rupees(led?.available), 'Earned minus waiting')}
          </div>
          {own && (
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <Input label="Claim amount (₹)" className="w-52" inputMode="numeric" maxLength={8} placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
                error={Number(amount) > (led?.available ?? 0) ? `More than ${rupees(led?.available)}` : undefined} />
              <Button icon={Check} loading={busy} disabled={!amount || Number(amount) > (led?.available ?? 0)} onClick={claim} className="mb-0.5">Claim</Button>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-ink-200">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-ink-50 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2">Status</th></tr>
              </thead>
              <tbody>
                {!claims?.length ? (
                  <tr><td colSpan={3}><EmptyState title="No claims yet" message="Your claims and their status show here." /></td></tr>
                ) : claims.map((c) => (
                  <tr key={c.id} className="border-t border-ink-100">
                    <td className="px-3 py-2">{formatDate(c.requestedAt?.slice(0, 10))}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{rupees(c.amount)}</td>
                    <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CLAIM_STATUS_TONE[c.status]}`}>{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card title={<span className="flex items-center gap-2"><CalendarOff className="size-5 text-brand-600" aria-hidden /> Week off</span>} description="A full week of entries (Mon to Sat and the Sunday) adds 1. Each declared week off takes 1 away.">
            <div className="grid grid-cols-2 gap-3">
              {stat('Your available week off', wo ? wo.available : '…', `Earned ${wo?.earned ?? 0} · taken ${wo?.taken ?? 0}`, 'text-brand-700')}
              {stat('Leave declared', wo ? wo.leaves : '…', 'Declared as Leave')}
            </div>
          </Card>
          <Card
            title={<span className="flex items-center gap-2"><Users className="size-5 text-brand-600" aria-hidden /> Students</span>}
            actions={canReset && <Button size="sm" variant="secondary" icon={RotateCcw} onClick={reset}>Reset counts</Button>}
          >
            <div className="grid grid-cols-2 gap-3">
              {stat('Referred students', counters?.referred ?? 0, 'Verified by MIS')}
              {stat('Students trained', counters?.students ?? 0, `College ${counters?.collegeStudents ?? 0} · Center ${counters?.centerStudents ?? 0}`)}
            </div>
            <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-500"><GraduationCap className="size-3.5" aria-hidden /> From the Total Students of your batches.</p>
          </Card>
        </div>
      </div>

      <Card className="mt-5" title={<span className="flex items-center gap-2"><UserPlus className="size-5 text-brand-600" aria-hidden /> Students referred by you</span>} description="Add the name and phone of each student you referred. MIS verifies them, then they count above.">
        {own && (
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Input label="Student name" className="w-64" maxLength={100} value={ref.studentName} onChange={(e) => setRef({ ...ref, studentName: e.target.value })} />
            <Input label="Student phone no" className="w-52" inputMode="tel" maxLength={15} value={ref.phone} onChange={(e) => setRef({ ...ref, phone: e.target.value.replace(/[^\d+]/g, '') })} />
            <Button icon={Check} loading={saving} onClick={saveRef} className="mb-0.5">Save</Button>
          </div>
        )}
        {!refs?.length ? (
          <p className="text-[13px] text-ink-500">{refs ? 'No referred students yet.' : 'Loading…'}</p>
        ) : (
          <ul className="divide-y divide-ink-100 rounded-lg border border-ink-200 text-[13px]">
            {refs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span><b className="text-ink-900">{r.studentName}</b> <span className="text-ink-500">· {r.phone}</span></span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.verified ? 'bg-success-50 text-success-700' : 'bg-ink-100 text-ink-600'}`}>{r.verified ? 'Verified' : 'Waiting for MIS'}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {popup != null && <ClaimedPopup amount={popup} onClose={() => setPopup(null)} />}
    </>
  );
}
