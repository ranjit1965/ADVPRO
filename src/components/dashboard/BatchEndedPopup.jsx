import { useEffect, useState } from 'react';
import { BellOff, CalendarCheck, Save, X } from 'lucide-react';
import * as api from '../../services/api';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/format';

/**
 * v93: MIS role only. When a batch's end date (and class end time) is reached, one pop-up lists the batch no,
 * the assigned faculty and the batch dates together. It shows again on every page load until MIS presses Close.
 */
export default function BatchEndedPopup() {
  const { user } = useAuth();
  const toast = useToast();
  const admin = user?.role !== 'MIS'; // v99: Admin / Super Admin enter the Total Students of each completed batch
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [vals, setVals] = useState({});
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('batchStudentsHidden') === '1'; } catch { return false; } });
  const saveStudents = async (b) => {
    const n = vals[b.id];
    if (n === undefined || n === '') return;
    setBusy(b.id);
    try {
      await api.setBatchStudents(b.batchId, Number(n));
      toast.success(`Total students of ${b.batchNo} saved.`);
      setList((l) => l.filter((x) => x.id !== b.id));
    } catch (e) {
      toast.error(e.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const later = () => { try { sessionStorage.setItem('batchStudentsHidden', '1'); } catch { /* ignore */ } setHidden(true); };
  useEffect(() => {
    let live = true;
    api.getBatchAlerts().then((l) => live && setList(l || [])).catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!list.length || hidden) return null;

  const close = async () => {
    setBusy(true);
    try {
      await api.closeBatchAlerts(list.map((b) => b.id));
      setList([]);
    } catch {
      setBusy(false); // stays open so the close can be tried again
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-ink-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="batch-ended-title">
      <div className="animate-drop-in w-full max-w-3xl rounded-2xl border border-brand-200 bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-brand-50 text-brand-700"><CalendarCheck className="size-5" aria-hidden /></div>
          <div>
            <h2 id="batch-ended-title" className="text-lg font-bold text-ink-900">Batch completed</h2>
            <p className="text-[13px] text-ink-500">{admin ? `${list.length} completed batch${list.length > 1 ? 'es need' : ' needs'} the total number of students. Enter it and press Save; it comes back until all are entered.` : `${list.length} batch${list.length > 1 ? 'es have' : ' has'} reached the end date. Snooze shows it again at the next sign-in; Close removes it.`}</p>
          </div>
        </div>
        <div className="mt-4 max-h-[50vh] overflow-auto rounded-lg border border-ink-100">
          <table className="w-full text-left text-[13px]">
            <thead className="sticky top-0 bg-ink-50 text-xs text-ink-500">
              <tr><th className="px-3 py-2">Batch No</th><th className="px-3 py-2">Faculty</th><th className="px-3 py-2">Start date</th><th className="px-3 py-2">End date</th>{admin && <th className="px-3 py-2">Total students</th>}</tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id} className="border-t border-ink-100">
                  <td className="px-3 py-2 font-semibold text-ink-900">{b.batchNo}</td>
                  <td className="px-3 py-2">{b.faculty}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(b.startDate)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{b.endDate ? formatDate(b.endDate) : '-'}</td>
                  {admin && (
                    <td className="px-3 py-2">
                      <div className="flex items-end gap-2">
                        <div className="w-24"><Input aria-label={`Total students of ${b.batchNo}`} inputMode="numeric" maxLength={5} placeholder="0" value={vals[b.id] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [b.id]: e.target.value.replace(/\D/g, '') }))} /></div>
                        <Button size="sm" icon={Save} loading={busy === b.id} disabled={(vals[b.id] ?? '') === ''} onClick={() => saveStudents(b)}>Save</Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 flex justify-end">
          <div className="flex gap-2"><Button variant="secondary" icon={BellOff} onClick={later}>Snooze</Button>{!admin && <Button variant="secondary" icon={X} loading={busy === true} onClick={close}>Close</Button>}</div>
        </div>
      </div>
    </div>
  );
}
