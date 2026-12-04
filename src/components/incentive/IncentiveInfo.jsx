import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Eye, File, FileImage, FilePieChart, FileSpreadsheet, FileText, FileUp, Trash2 } from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { formatDateTime } from '../../utils/format';
import * as api from '../../services/api';

const ICON = { image: FileImage, pdf: FileText, ppt: FilePieChart, doc: FileText, sheet: FileSpreadsheet };
const KIND = { image: 'Image', pdf: 'PDF', ppt: 'PowerPoint', doc: 'Document', sheet: 'Spreadsheet', video: 'Video', file: 'File' };
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** v87: Incentive info files. MIS and HR (and Admin / Super Admin) add any file; everyone sees them in HR Policy. */
export default function IncentiveInfo({ canUpload }) {
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef(null);
  const [files, setFiles] = useState(null);
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => { api.listIncentiveInfo().then(setFiles).catch(() => setFiles([])); }, []);
  useEffect(load, [load]);

  const upload = async (list) => {
    const picked = Array.from(list || []);
    if (fileRef.current) fileRef.current.value = '';
    for (const file of picked) {
      if (file.size > 40 * 1024 * 1024) { toast.error(`${file.name} is bigger than 40 MB.`); continue; }
      try {
        await api.uploadIncentiveInfo(file, (n, total) => setProgress(`Uploading ${file.name}… ${Math.round((n / total) * 100)}%`));
        toast.success(`${file.name} added to Incentive info.`);
      } catch (e) {
        toast.error(e.message);
      }
    }
    setProgress('');
    load();
  };
  const open = async (f, download) => {
    setBusy(f.fileId);
    try {
      const blob = await api.downloadIncentiveInfo(f);
      const url = URL.createObjectURL(blob);
      if (!download && (f.kind === 'image' || f.kind === 'pdf')) {
        window.open(url, '_blank', 'noopener');
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const remove = async (f) => {
    if (!(await confirm({ title: 'Remove file', message: `Remove ${f.name} from Incentive info?`, confirmLabel: 'Remove', tone: 'danger' }))) return;
    try {
      await api.deleteIncentiveInfo(f.fileId);
      toast.success('File removed.');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (!canUpload && !(files || []).length) return null;
  return (
    <Card
      className="mt-5"
      title="Incentive info"
      description="Incentive details and documents shared by MIS and HR."
      actions={canUpload && (
        <>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button variant="secondary" icon={FileUp} loading={!!progress} onClick={() => fileRef.current?.click()}>Add file</Button>
        </>
      )}
    >
      {progress && <p className="mb-2 text-[13px] text-brand-700" role="status">{progress}</p>}
      {!(files || []).length ? (
        <p className="text-sm text-ink-500">No file added yet. Any format works: image, PDF, PowerPoint, Word, Excel.</p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {files.map((f) => {
            const Icon = ICON[f.kind] || File;
            return (
              <li key={f.fileId} className="flex flex-wrap items-center gap-3 py-2.5">
                <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-900">{f.name}</p>
                  <p className="text-xs text-ink-500">{KIND[f.kind] || 'File'} · {size(f.size)} · {f.uploadedBy} · {formatDateTime(f.uploadedAt)}</p>
                </div>
                {(f.kind === 'image' || f.kind === 'pdf') && <Button size="sm" variant="secondary" icon={Eye} disabled={busy === f.fileId} onClick={() => open(f, false)}>View</Button>}
                <Button size="sm" variant="secondary" icon={Download} disabled={busy === f.fileId} onClick={() => open(f, true)}>Download</Button>
                {canUpload && <Button size="sm" variant="ghost" icon={Trash2} className="hover:!bg-danger-50 hover:!text-danger-600" onClick={() => remove(f)}>Remove</Button>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
