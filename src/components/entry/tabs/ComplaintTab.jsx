import { Info } from 'lucide-react';
import Textarea from '../../ui/Textarea';
import SearchableSelect from '../../ui/SearchableSelect';
import { makeField } from '../fieldProps';

/**
 * v108 Raise Complaint: Issue Name (dropdown; Admin / Super Admin add the values in Master > Dropdown Values >
 * "Raise Complaint: Issue Name") and Issue Remarks (typed by the faculty). Saved, edited and deleted like every
 * other entry. Its time is counted with Others (not activity performance).
 */
export default function ComplaintTab({ values, errors, set, lookups }) {
  const f = makeField('complaint', values, errors, set);
  const issues = lookups.complaintIssues || [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SearchableSelect label="Issue Name" required className="lg:col-span-4" sort={false} options={issues.map((h) => ({ value: h, label: h }))} placeholder={issues.length ? 'Select the issue' : 'No issue names yet (ask Admin)'} {...f('issueName')} />
        <Textarea label="Issue Remarks" required className="lg:col-span-8" rows={3} maxLength={500} placeholder="Describe the issue you want to raise" {...f('issueRemarks')} />
      </div>
      <p className="flex items-start gap-2 rounded-lg border border-info-600/20 bg-info-50 px-3 py-2.5 text-[13px] text-info-700">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>The time of a Raise Complaint entry is counted with <b>Others</b>, not as activity performance. Admin adds the Issue Names in Master &rsaquo; Dropdown Values.</span>
      </p>
    </div>
  );
}
