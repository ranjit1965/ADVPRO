import { useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import Button from './Button';
import { useToast } from '../../context/ToastContext';

/**
 * v67: Excel (.xlsx), PDF and (optionally) Print buttons. onExport('xlsx' | 'pdf') builds and saves the file.
 */
export default function ExportMenu({ onExport, print = false, disabled }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const run = (fmt) => async () => {
    setBusy(fmt);
    try {
      await onExport(fmt);
      toast.success(fmt === 'pdf' ? 'PDF downloaded.' : 'Excel file downloaded.');
    } catch (e) {
      toast.error(`Could not create the file: ${e.message}`);
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <Button variant="secondary" icon={FileSpreadsheet} loading={busy === 'xlsx'} disabled={disabled} onClick={run('xlsx')}>Excel</Button>
      <Button variant="secondary" icon={FileText} loading={busy === 'pdf'} disabled={disabled} onClick={run('pdf')}>PDF</Button>
      {print && <Button variant="secondary" icon={Printer} disabled={disabled} onClick={() => window.print()}>Print</Button>}
    </>
  );
}
