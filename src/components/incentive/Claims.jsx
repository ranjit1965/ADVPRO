import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeIndianRupee, Check, X } from 'lucide-react';
import * as api from '../../services/api';
import { hasSection } from '../../utils/permissions';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';

export const CLAIM_ROLES = ['MIS', 'ADMIN', 'MANAGER'];
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function usePending(enabled, every = 30000) {
  const [list, setList] = useState([]);
  const load = useCallback(() => {
    if (enabled) api.getClaims('Pending').then(setList).catch(() => {});
  }, [enabled]);
  useEffect(() => {
    load();
    if (!enabled) return undefined;
    const t = setInterval(load, every);
    return () => clearInterval(t);
  }, [load, enabled, every]);
  return [list, load];
}

function useDecide(reload) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  return [busy, async (c, action) => {
    setBusy(c.id);
    try {
      await api.decideClaim(c.id, action);
      toast.success(action === 'approve' ? `${rupees(c.amount)} approved for ${c.facultyName}.` : 'Claim rejected.');
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  }];
}

function Row({ c, busy, onDecide }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
      <span>
        <b className="text-ink-900">{c.facultyName}</b> <span className="text-ink-500">({c.facultyCode})</span> claims <b className="text-ink-900">{rupees(c.amount)}</b>
        <span className="block text-[11px] text-ink-500">{formatDateTime(c.requestedAt)}</span>
      </span>
      <span className="flex gap-2">
        <Button size="sm" icon={Check} loading={busy === c.id} onClick={() => onDecide(c, 'approve')}>Approved</Button>
        <Button size="sm" variant="secondary" icon={X} disabled={busy === c.id} onClick={() => onDecide(c, 'reject')}>Reject</Button>
      </span>
    </li>
  );
}

/** Dashboard of MIS, Admin and Super Admin: incentive claims waiting for approval. */
export function ClaimsCard() {
  const { user } = useAuth();
  const enabled = (hasSection(user, 'mis') || hasSection(user, 'admin'));
  const [list, reload] = usePending(enabled);
  const [busy, decide] = useDecide(reload);
  if (!enabled || !list.length) return null;
  return (
    <Card className="mb-5" title={<span className="flex items-center gap-2"><BadgeIndianRupee className="size-5 text-brand-600" aria-hidden /> Incentive claims waiting ({list.length})</span>} description="Click Approved to move the amount from Earned to Claimed in the faculty's dashboard." bodyClassName="p-0">
      <ul className="divide-y divide-ink-100">{list.map((c) => <Row key={c.id} c={c} busy={busy} onDecide={decide} />)}</ul>
    </Card>
  );
}

/** Pop-up on any page for MIS, Admin and Super Admin when a faculty sends a claim (checked every 30 seconds). */
export function ClaimWatcher() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const enabled = (hasSection(user, 'mis') || hasSection(user, 'admin'));
  const [list, reload] = usePending(enabled, 20000);
  const [hidden, setHidden] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('der.claimSeen') || '[]');
    } catch {
      return [];
    }
  });
  const [busy, decide] = useDecide(reload);
  const fresh = list.filter((c) => !hidden.includes(c.id));
  const hide = () => {
    const next = [...hidden, ...fresh.map((c) => c.id)];
    setHidden(next);
    try {
      sessionStorage.setItem('der.claimSeen', JSON.stringify(next));
    } catch { /* private window */ }
  };
  if (!enabled || !fresh.length) return null;
  return (
    <div className="no-print animate-toast-in fixed top-20 right-4 z-[70] w-full max-w-sm rounded-xl border border-brand-200 bg-white p-4 shadow-pop" role="alert">
      <div className="mb-2 flex items-center gap-2">
        <span className="relative grid size-8 place-items-center rounded-full bg-brand-50 text-brand-700">
          <span className="absolute inset-0 animate-ping rounded-full bg-brand-200 opacity-60" aria-hidden />
          <BadgeIndianRupee className="relative size-4" aria-hidden />
        </span>
        <p className="flex-1 font-semibold text-ink-900">New incentive claim{fresh.length > 1 ? 's' : ''}</p>
        <button type="button" onClick={hide} className="rounded p-1 text-ink-500 hover:bg-ink-100" aria-label="Close"><X className="size-4" /></button>
      </div>
      <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto">
        {fresh.slice(0, 5).map((c) => <Row key={c.id} c={c} busy={busy} onDecide={decide} />)}
      </ul>
      {fresh.length > 5 && <p className="mt-1 text-[12px] text-ink-500">and {fresh.length - 5} more on the dashboard.</p>}
      <div className="mt-2 text-right"><Button size="sm" variant="ghost" onClick={() => { hide(); navigate('/'); }}>Open dashboard</Button></div>
    </div>
  );
}
