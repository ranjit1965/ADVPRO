import { useCallback, useEffect, useState } from 'react';
import { Layers, Save } from 'lucide-react';
import * as api from '../../services/api';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/format';

/** Faculty dashboard (v66): the faculty's batch records. Total Students is entered once the batch is Completed. */
export default function MyBatches({ code, own, onChanged, className = 'mt-5' }) {
  const toast = useToast();
  const { user } = useAuth();
  const canSave = ['ADMIN', 'MANAGER'].includes(user?.role); // v100: only Admin and Super Admin store Total Students
  const [rows, setRows] = useState(null);
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api.getMyBatches(code).then(setRows).catch(() => setRows([])), [code]);
  useEffect(() => { setRows(null); load(); }, [load]);

  const save = async (b) => {
    setBusy(b.id);
    try {
      await api.setBatchStudents(b.id, Number(vals[b.id]));
      toast.success(`Total students saved for ${b.batchNo}.`);
      setVals((v) => ({ ...v, [b.id]: undefined }));
      load();
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Card className={className} bodyClassName="p-0" title={<span className="flex items-center gap-2"><Layers className="size-5 text-brand-600" aria-hidden /> Batch records</span>} description={canSave ? 'Enter Total Students of a batch once it is Completed. They add to Students trained.' : 'Your batches. Total Students is entered by Admin once a batch is Completed and adds to Students trained.'}>
      {!rows?.length ? (
        <p className="p-5 text-[13px] text-ink-500">{rows ? 'No batches given yet.' : 'Loading…'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead className="bg-ink-50 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
              <tr><th className="px-3 py-2">Batch</th><th className="px-3 py-2">Course</th><th className="px-3 py-2">Start</th><th className="px-3 py-2">End</th><th className="px-3 py-2">Mode</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Total students</th></tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const done = b.status === 'Completed';
                const v = vals[b.id] ?? String(b.totalStudents ?? '');
                return (
                  <tr key={b.id} className="border-t border-ink-100">
                    <td className="px-3 py-2 font-medium text-ink-900">{b.batchNo}</td>
                    <td className="px-3 py-2">{b.courseId}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{b.startDate ? formatDate(b.startDate) : '–'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{b.endDate ? formatDate(b.endDate) : '–'}</td>
                    <td className="px-3 py-2">{b.mode}</td>
                    <td className="px-3 py-2">{b.status}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-2">
                        {done && canSave ? (
                          <>
                            <input aria-label={`Total students of ${b.batchNo}`} inputMode="numeric" maxLength={5} className="field-control h-8 w-20 text-right" value={v} onChange={(e) => setVals((x) => ({ ...x, [b.id]: e.target.value.replace(/\D/g, '') }))} />
                            <Button size="sm" variant="secondary" icon={Save} loading={busy === b.id} disabled={v === '' || v === String(b.totalStudents ?? '')} onClick={() => save(b)}>Save</Button>
                          </>
                        ) : (
                          <span className="tabular-nums">{b.totalStudents === '' || b.totalStudents == null ? <span className="text-ink-400">{done ? '–' : 'After completion'}</span> : b.totalStudents}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
