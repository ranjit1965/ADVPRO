import { useCallback, useEffect, useState } from 'react';
import { BadgeIndianRupee, CalendarOff, Check, CheckCircle2, RotateCcw, UserPlus, Users } from 'lucide-react';
import * as api from '../../services/api';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';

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
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null);
  const [refs, setRefs] = useState(null);
  const [ref, setRef] = useState({ studentName: '', phone: '' });
  const [saving, setSaving] = useState(false);

  const loadRefs = useCallback(() => api.getReferrals(own ? { mine: true } : { code }).then(setRefs).catch(() => setRefs([])), [own, code]);
  useEffect(() => {
    setRefs(null);
    loadRefs();
    const t = setInterval(loadRefs, 60000); // a verified student drops off the list an hour after the verification
    return () => clearInterval(t);
  }, [loadRefs]);

  const led = data?.ledger;
  const counters = data?.counters;
  const wo = data?.weekOff;
  const room = led?.available ?? 0;

  const claim = async () => {
    const n = Number(amount);
    if (!n || n <= 0) return toast.error('Enter the amount to claim.');
    if (n > room) return toast.error(`You can claim at most ${rupees(room)}.`);
    setBusy(true);
    try {
      const r = await api.claimIncentive(n);
      setAmount('');
      setPopup(n);
      if (r.mail && r.mail !== 'sent') toast.warning(`Claim saved. Email: ${r.mail}`);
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
      loadRefs();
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

  const row = (label, value, tone) => (
    <div className="flex items-baseline justify-between gap-2 border-b border-ink-100 py-1.5 last:border-0">
      <dt className="text-[12px] text-ink-500">{label}</dt>
      <dd className={`text-[15px] font-bold tabular-nums ${tone || 'text-ink-900'}`}>{loading ? '…' : value}</dd>
    </div>
  );
  const title = (Icon, text) => <span className="flex items-center gap-2 text-sm"><Icon className="size-4 text-brand-600" aria-hidden /> {text}</span>;
  const cardCls = 'h-full';

  return (
    <>
      <div className="mt-5 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className={cardCls} title={title(BadgeIndianRupee, 'Incentive')}>
          <dl>
            {row('Earned amount', rupees(led?.balance), 'text-success-700')}
            {row('Claimed', rupees(led?.claimed))}
            {row('Waiting for approval', rupees(led?.pending))}
          </dl>
          {own && (
            <div className="mt-3 flex items-start gap-2">
              <Input label="Claim amount (₹)" className="min-w-0 flex-1" inputMode="numeric" maxLength={8} placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
                error={Number(amount) > room ? `Maximum ${rupees(room)}` : undefined} />
              <Button icon={Check} loading={busy} disabled={!amount || Number(amount) > room} onClick={claim} className="mt-[26px]">Claim</Button>
            </div>
          )}
        </Card>

        <Card className={cardCls} title={title(CalendarOff, 'Week off')}>
          <dl>
            {row('Your available week off', wo ? wo.available : '…', 'text-brand-700')}
            {row('Earned', wo ? wo.earned : '…')}
            {row('Taken', wo ? wo.taken : '…')}
            {row('Leave declared', wo ? wo.leaves : '…')}
          </dl>
        </Card>

        <Card className={cardCls} title={title(UserPlus, 'Students referred by you')}>
          {own && (
            <div className="mb-3 grid grid-cols-1 gap-2">
              <Input label="Student name" maxLength={100} value={ref.studentName} onChange={(e) => setRef({ ...ref, studentName: e.target.value })} />
              <div className="flex items-end gap-2">
                <Input label="Student phone no" className="min-w-0 flex-1" inputMode="tel" maxLength={15} value={ref.phone} onChange={(e) => setRef({ ...ref, phone: e.target.value.replace(/[^\d+]/g, '') })} />
                <Button icon={Check} loading={saving} onClick={saveRef} className="mb-5">Save</Button>
              </div>
            </div>
          )}
          {!refs?.length ? (
            <p className="text-[12px] text-ink-500">{refs ? 'No students to show.' : 'Loading…'}</p>
          ) : (
            <ul className="max-h-32 divide-y divide-ink-100 overflow-y-auto rounded-lg border border-ink-200 text-[12px]">
              {refs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 px-2 py-1.5">
                  <span className="min-w-0 truncate"><b className="text-ink-900">{r.studentName}</b> <span className="text-ink-500">{r.phone}</span></span>
                  <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${r.verified ? 'bg-success-50 text-success-700' : 'bg-ink-100 text-ink-600'}`}>{r.verified ? 'Verified' : 'Waiting'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className={cardCls} title={title(Users, 'Students')} actions={canReset && <Button size="sm" variant="secondary" icon={RotateCcw} onClick={reset}>Reset</Button>}>
          <dl>
            {row('Referred students (verified)', counters?.referred ?? 0)}
            {row('Students trained', counters?.students ?? 0)}
            {row('College', counters?.collegeStudents ?? 0)}
            {row('Center', counters?.centerStudents ?? 0)}
          </dl>
        </Card>
      </div>
      {popup != null && <ClaimedPopup amount={popup} onClose={() => setPopup(null)} />}
    </>
  );
}
