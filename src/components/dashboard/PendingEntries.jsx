import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useToast } from '../../context/ToastContext';
import { getPendingEntries, sendPendingReminder } from '../../services/api';

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the local time zone

/** v85: HR dashboard: who has not completed the daily entry of a date, with their WhatsApp number and a Send button. */
export default function PendingEntries({ canSend }) {
  const toast = useToast();
  const [mode, setMode] = useState('overdue'); // overdue (38+ hours) or a picked date
  const [date, setDate] = useState(today());
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    getPendingEntries(mode === 'date' ? date : undefined).then(setData).catch((e) => setError(e.message || 'Could not load'));
  }, [mode, date]);
  useEffect(load, [load]);

  const send = async (row) => {
    setBusy(row.code);
    try {
      await sendPendingReminder(row.code, row.sendDate);
      toast.success(`Reminder sent to ${row.name}.`);
      load();
    } catch (e) {
      toast.error(e.message || 'Could not send');
    } finally {
      setBusy('');
    }
  };

  const rows = data?.rows || [];
  return (
    <Card className="mb-5 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-900">Entry not completed ({rows.length})</p>
          <p className="text-xs text-ink-500">
            {mode === 'overdue' ? `Daily entry still missing ${data?.afterHours || 38} hours after the day ended. Send a WhatsApp reminder; the login becomes inactive 72 hours after the missed day's deadline.` : 'People with no daily entry on this date. Sundays, holidays, Leave and Week off are left out.'}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="inline-flex rounded-lg border border-ink-200 p-0.5 text-xs">
            <button type="button" onClick={() => setMode('overdue')} className={`rounded-md px-2.5 py-1.5 ${mode === 'overdue' ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-600'}`}>{data?.afterHours || 38}+ hours</button>
            <button type="button" onClick={() => setMode('date')} className={`rounded-md px-2.5 py-1.5 ${mode === 'date' ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-600'}`}>Pick a date</button>
          </div>
          {mode === 'date' && <div className="w-40"><Input label="Date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} /></div>}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-danger-600">{error}</p>}
      {data && rows.length === 0 && <p className="mt-3 text-sm text-ink-500">Nobody is pending here.</p>}
      {rows.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-xs uppercase text-ink-500">
              <tr><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Missed day(s)</th><th className="py-2 pr-3">WhatsApp</th><th className="py-2 pr-3">Status</th>{canSend && <th className="py-2" />}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-t border-ink-100">
                  <td className="py-2 pr-3 font-medium text-ink-900">{r.name}</td>
                  <td className="py-2 pr-3 text-ink-600">{r.code}</td>
                  <td className="py-2 pr-3 text-ink-700">{r.days.map((d) => d.split('-').reverse().slice(0, 2).join('/')).join(', ')}{r.inactiveOn && <span className="block text-[11px] text-danger-600">Inactive from {r.inactiveOn.split('-').reverse().join('/')}</span>}</td>
                  <td className="py-2 pr-3 text-ink-700">{r.phone || <span className="text-danger-600">No number</span>}</td>
                  <td className="py-2 pr-3 text-ink-600">{r.sentAt ? `Reminder sent ${new Date(r.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : r.canSend ? 'Not completed' : 'Not due yet'}</td>
                  {canSend && (
                    <td className="py-2 text-right">
                      <Button size="sm" variant="secondary" icon={r.sentAt ? MessageCircle : Send} disabled={!r.phone || !r.canSend || busy === r.code} title={r.canSend ? undefined : `Available ${data?.afterHours || 38} hours after the day ends`} onClick={() => send(r)}>
                        {busy === r.code ? 'Sending…' : r.sentAt ? 'Send again' : 'Send'}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && !data.whatsappReady && canSend && <p className="mt-3 text-xs text-warning-700">WhatsApp template is not set up yet (WA_PENDING_TEMPLATE_NAME in backend/.env), so Send will show an error.</p>}
    </Card>
  );
}
