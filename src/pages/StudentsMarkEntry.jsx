import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eraser, LogOut, Plus, Save, Trash2 } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import RadioGroup from '../components/ui/RadioGroup';
import DataTable from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import ExportMenu from '../components/ui/ExportMenu';
import { PageLoader } from '../components/ui/Loading';
import { useAuth } from '../context/AuthContext';
import { useLookups } from '../context/LookupsContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useAsync } from '../hooks/useAsync';
import { exportTable } from '../utils/export';
import { formatDate } from '../utils/format';
import * as api from '../services/api';

const EXAM_TYPES = ['Internal Test 1', 'Internal Test 2', 'Model Exam', 'Final Practical'];
const MODES = [{ value: 'batch', label: 'Add by batch' }, { value: 'student', label: 'Add by student name' }];
const ROW = () => ({ name: '', marks: '', absent: false });
const EMPTY = { mode: 'batch', batchNo: '', courseId: '', examType: '', totalMarks: '100' };
const VIEW_ALL = ['HR', 'MIS', 'ADMIN', 'MANAGER'];
const pct = (r) => (r.absent || r.marksGained == null ? '' : `${Math.round((r.marksGained / r.totalMarks) * 1000) / 10}%`);

/**
 * Faculty › Students Mark Entry (v78): add the marks of an exam by batch (only the batches assigned to the faculty) or by
 * student name with the course. Each record keeps the student name, course, marks gained and total marks assigned.
 * Every saved record is listed below and can be downloaded as an Excel / PDF file.
 */
export default function StudentsMarkEntry() {
  const { user } = useAuth();
  const { lookups } = useLookups();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [rows, setRows] = useState([ROW()]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState({ batchNo: '', examType: '', q: '' });
  const list = useAsync(() => api.getStudentMarks(filter), [filter.batchNo, filter.examType, filter.q]);
  const seeAll = VIEW_ALL.includes(user.role);

  const batches = useMemo(() => (lookups?.batchList || [])
    .filter((b) => seeAll || b.faculty.includes(user.code)) // only the batches assigned to this faculty
    .sort((a, b) => (a.status === 'Completed') - (b.status === 'Completed') || (b.startDate || '').localeCompare(a.startDate || ''))
    .map((b) => ({ value: b.batchNo, label: [b.batchNo, b.courseId, b.status === 'Completed' && 'Completed'].filter(Boolean).join(' · '), courseId: b.courseId })), [lookups, user, seeAll]);
  if (!lookups) return <PageLoader />;
  const examTypes = lookups.examTypes?.length ? lookups.examTypes : EXAM_TYPES; // Admin / HR edit them in Dropdown Values

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pickBatch = (e) => {
    const b = batches.find((x) => x.value === e.target.value);
    setForm((f) => ({ ...f, batchNo: e.target.value, courseId: b?.courseId && lookups.courses.some((c) => c.id === b.courseId) ? b.courseId : f.courseId }));
  };
  const setRow = (i, patch) => setRows((rs) => rs.map((r, x) => (x === i ? { ...r, ...patch } : r)));
  const dirty = rows.some((r) => r.name || r.marks);

  const save = async () => {
    const errs = {};
    if (form.mode === 'batch' && !form.batchNo) errs.batchNo = 'Choose the batch';
    if (!form.courseId) errs.courseId = 'Choose the course';
    if (!form.examType) errs.examType = 'Required';
    const total = Number(form.totalMarks);
    if (!(total > 0)) errs.totalMarks = 'Enter the total marks';
    rows.forEach((r, i) => {
      if (!r.name.trim()) errs[`n${i}`] = 'Name';
      if (!r.absent) {
        if (r.marks === '' || Number.isNaN(Number(r.marks))) errs[`m${i}`] = 'Marks';
        else if (Number(r.marks) > total) errs[`m${i}`] = `0–${total}`;
      }
    });
    setErrors(errs);
    if (Object.keys(errs).length) return toast.error('Check the highlighted fields.');
    setSaving(true);
    try {
      const r = await api.saveStudentMarks({
        batchNo: form.mode === 'batch' ? form.batchNo : '', courseId: form.courseId, examType: form.examType, totalMarks: total,
        rows: rows.map((x) => ({ studentName: x.name.trim(), absent: x.absent, marksGained: x.absent ? null : Number(x.marks) })),
      });
      toast.success(`${r.saved} mark record${r.saved === 1 ? '' : 's'} saved.`);
      setRows([ROW()]);
      list.reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };
  const clear = async () => {
    if (dirty && !(await confirm({ title: 'Clear', message: 'Clear the form and unsaved marks?', confirmLabel: 'Clear' }))) return;
    setForm(EMPTY);
    setRows([ROW()]);
    setErrors({});
  };
  const exit = async () => {
    if (dirty && !(await confirm({ title: 'Exit without saving?', message: 'You have unsaved marks.', confirmLabel: 'Exit', tone: 'danger' }))) return;
    navigate('/');
  };
  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete record', message: `Delete the marks of ${r.studentName}?`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.deleteStudentMark(r.id);
      toast.success('Deleted.');
      list.reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const records = list.data || [];
  const columns = [
    { header: 'Date', value: (r) => formatDate(r.createdAt) },
    { header: 'Student name', value: (r) => r.studentName },
    { header: 'Batch no', value: (r) => r.batchNo || '' },
    { header: 'Course', value: (r) => `${r.courseId}${r.courseName ? ` – ${r.courseName}` : ''}` },
    { header: 'Exam', value: (r) => r.examType },
    { header: 'Marks gained', value: (r) => (r.absent ? 'AB' : r.marksGained) },
    { header: 'Total marks', value: (r) => r.totalMarks },
    { header: 'Percentage', value: (r) => pct(r) },
    { header: 'Entered by', value: (r) => r.facultyName },
  ];
  const download = (fmt) => exportTable(fmt, `student-marks-${new Date().toISOString().slice(0, 10)}`, columns, records, 'Students Mark Entry');

  return (
    <>
      <PageHeader title="Students Mark Entry" breadcrumb={[{ label: 'Faculty' }, { label: 'Students Mark Entry' }]} description="Add marks by batch or by student name. Every record keeps the course, marks gained and total marks, and can be downloaded." />
      <Card className="mb-5" title="Add marks">
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <RadioGroup label="Add by" className="sm:col-span-2 lg:col-span-6" value={form.mode} onChange={(v) => setForm((f) => ({ ...f, mode: v, batchNo: v === 'batch' ? f.batchNo : '' }))} options={MODES} />
          {form.mode === 'batch' && (
            <Select searchable label="Batch No" required className="lg:col-span-2" placeholder={batches.length ? 'Select' : 'No batch assigned'} options={batches} value={form.batchNo} onChange={pickBatch} error={errors.batchNo} />
          )}
          <Select searchable label="Course" required className="lg:col-span-2" options={lookups.courses.map((c) => ({ value: c.id, label: `${c.id} – ${c.name}`, alt: [c.name] }))} value={form.courseId} onChange={set('courseId')} error={errors.courseId} />
          <Select label="Exam Type" required options={examTypes} value={form.examType} onChange={set('examType')} error={errors.examType} />
          <Input label="Total marks assigned" required inputMode="decimal" value={form.totalMarks} onChange={(e) => setForm((f) => ({ ...f, totalMarks: e.target.value.replace(/[^\d.]/g, '') }))} error={errors.totalMarks} />
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[13px]">
            <thead className="text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
              <tr><th className="w-10 py-2">#</th><th className="py-2 pr-3">Student name</th><th className="w-40 py-2 pr-3">Marks gained{form.totalMarks ? ` / ${form.totalMarks}` : ''}</th><th className="w-24 py-2">Absent</th><th className="w-12 py-2" /></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-ink-100 align-top">
                  <td className="py-2 text-ink-500 tabular-nums">{i + 1}</td>
                  <td className="py-1.5 pr-3"><input aria-label={`Student name ${i + 1}`} className="field-control py-1.5" maxLength={120} value={r.name} aria-invalid={!!errors[`n${i}`]} onChange={(e) => setRow(i, { name: e.target.value })} /></td>
                  <td className="py-1.5 pr-3"><input aria-label={`Marks gained ${i + 1}`} inputMode="decimal" className="field-control py-1.5" disabled={r.absent} value={r.absent ? '' : r.marks} aria-invalid={!!errors[`m${i}`]} onChange={(e) => setRow(i, { marks: e.target.value.replace(/[^\d.]/g, '') })} />{errors[`m${i}`] && <p className="mt-0.5 text-xs text-danger-600">{errors[`m${i}`]}</p>}</td>
                  <td className="py-2"><label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-brand-600" checked={r.absent} onChange={(e) => setRow(i, { absent: e.target.checked, marks: '' })} /><span className="text-ink-600">AB</span></label></td>
                  <td className="py-1.5 text-right">{rows.length > 1 && <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove row ${i + 1}`} onClick={() => setRows((rs) => rs.filter((_, x) => x !== i))} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" icon={Plus} onClick={() => setRows((rs) => [...rs, ROW()])}>Add student</Button>
          <div className="flex flex-wrap gap-2">
            <Button icon={Save} onClick={save} loading={saving}>Save</Button>
            <Button variant="secondary" icon={Eraser} onClick={clear}>Clear</Button>
            <Button variant="secondary" icon={LogOut} onClick={exit}>Exit</Button>
          </div>
        </div>
      </Card>

      <Card bodyClassName="p-0" title="Saved marks" description={`${records.length} record${records.length === 1 ? '' : 's'}${seeAll ? '' : ' (yours)'}`} actions={<div className="flex gap-2"><ExportMenu disabled={!records.length} onExport={download} /></div>}>
        <div className="flex flex-wrap items-end gap-3 border-b border-ink-100 p-4">
          <Select searchable label="Batch No" className="w-56" placeholder="All" options={(lookups.batches || [])} value={filter.batchNo} onChange={(e) => setFilter((f) => ({ ...f, batchNo: e.target.value }))} />
          <Select label="Exam Type" className="w-52" placeholder="All" options={examTypes} value={filter.examType} onChange={(e) => setFilter((f) => ({ ...f, examType: e.target.value }))} />
          <Input label="Student name" className="w-56" placeholder="Search" value={filter.q} onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))} />
        </div>
        {!records.length ? (
          <EmptyState title="No marks saved" message="Saved marks are listed here and can be downloaded as Excel or PDF." />
        ) : (
          <DataTable
            dense
            rowKey="id"
            rows={records}
            columns={[
              { key: 'createdAt', header: 'Date', render: (r) => formatDate(r.createdAt) },
              { key: 'studentName', header: 'Student name', render: (r) => <span className="font-medium text-ink-900">{r.studentName}</span> },
              { key: 'batchNo', header: 'Batch no', render: (r) => r.batchNo || '–' },
              { key: 'course', header: 'Course', render: (r) => r.courseId },
              { key: 'examType', header: 'Exam' },
              { key: 'gained', header: 'Marks gained', render: (r) => (r.absent ? 'AB' : r.marksGained) },
              { key: 'totalMarks', header: 'Total marks' },
              { key: 'pct', header: '%', render: (r) => pct(r) },
              ...(seeAll ? [{ key: 'facultyName', header: 'Entered by' }] : []),
              { key: 'del', header: <span className="sr-only">Delete</span>, render: (r) => <Button size="sm" variant="ghost" icon={Trash2} className="hover:!bg-danger-50 hover:!text-danger-600" onClick={() => remove(r)}>Delete</Button> },
            ]}
          />
        )}
      </Card>
    </>
  );
}
