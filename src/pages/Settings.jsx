import { useState } from 'react';
import { KeyRound, Pencil, Save, UserRound } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import Select from '../components/ui/Select';
import RadioGroup from '../components/ui/RadioGroup';
import DescriptionList from '../components/ui/DescriptionList';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePreferences } from '../hooks/usePreferences';
import * as api from '../services/api';
import { ACTIVITY_TYPES } from '../utils/constants';
import { initials } from '../utils/format';

export default function Settings() {
  const { user, saveProfile } = useAuth();
  const isSuper = user.role === 'MANAGER';
  const [editing, setEditing] = useState(false);
  const [pf, setPf] = useState({});
  const [pfErr, setPfErr] = useState({});
  const [savingPf, setSavingPf] = useState(false);
  const openProfile = () => { setPf({ name: user.name || '', employeeId: user.employeeId || '', phone: user.phone || '', personalEmail: user.personalEmail || '', email: user.email || '', branch: user.branch || '', currentPassword: '' }); setPfErr({}); setEditing(true); };
  const saveMyProfile = async () => {
    const e = {};
    const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!pf.name.trim()) e.name = 'Required';
    if (pf.employeeId && !/^\d{1,10}$/.test(pf.employeeId)) e.employeeId = 'Numbers only';
    if (pf.phone && !/^\+?\d{10,15}$/.test(pf.phone.replace(/[\s-]/g, ''))) e.phone = '10-digit mobile';
    if (pf.personalEmail && !mail.test(pf.personalEmail)) e.personalEmail = 'Invalid email';
    if (pf.email && !mail.test(pf.email)) e.email = 'Invalid email';
    if (!pf.currentPassword) e.currentPassword = 'Enter your password to confirm';
    setPfErr(e);
    if (Object.keys(e).length) return;
    setSavingPf(true);
    try {
      await saveProfile({ ...pf, phone: pf.phone.replace(/[\s-]/g, ''), employeeId: pf.employeeId || null });
      toast.success('Profile updated.');
      setEditing(false);
    } catch (err) {
      setPfErr({ currentPassword: err.message });
    } finally {
      setSavingPf(false);
    }
  };
  // Only Admin (and the CEO & MD account) can change passwords; everyone else asks Admin.
  const canChangePassword = ['ADMIN', 'MANAGER'].includes(user.role);
  const toast = useToast();
  const [prefs, setPrefs] = usePreferences();
  const [draft, setDraft] = useState(prefs);
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [pwdErrors, setPwdErrors] = useState({});
  const [savingPwd, setSavingPwd] = useState(false);

  const savePrefs = async () => {
    try {
      await setPrefs(draft);
      toast.success('Preferences saved.');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!pwd.current) errs.current = 'Required';
    if (pwd.next.length < 8) errs.next = 'Use at least 8 characters';
    if (pwd.confirm !== pwd.next) errs.confirm = 'Passwords do not match';
    setPwdErrors(errs);
    if (Object.keys(errs).length) return;
    setSavingPwd(true);
    try {
      await api.changePassword(pwd.current, pwd.next);
      setPwd({ current: '', next: '', confirm: '' });
      toast.success('Password changed successfully.');
    } catch (err) {
      setPwdErrors({ current: err.message });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" description={canChangePassword ? 'Your profile, password and preferences.' : 'Your profile and preferences.'} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card title="Profile" className="xl:row-span-2">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-brand-100 text-lg font-semibold text-brand-800">{initials(user.name)}</span>
            <div>
              <p className="text-base font-semibold text-ink-900">{user.name}</p>
              <p className="text-[13px] text-ink-500">{user.email}</p>
            </div>
          </div>
          <DescriptionList
            className="mt-6 !grid-cols-1"
            items={[
              { label: 'User ID', value: user.userId },
              { label: 'Short Name', value: user.code },
              { label: 'Employee ID', value: user.employeeId },
              { label: 'Phone (WhatsApp)', value: user.phone },
              { label: 'Personal email', value: user.personalEmail },
              { label: 'Official email', value: user.email },
              { label: 'Branch', value: user.branch },
            ]}
          />
          <p className="mt-6 flex items-center gap-2 text-xs text-ink-500">
            <UserRound className="size-4" aria-hidden /> {isSuper ? 'Short Name and User ID cannot be changed here.' : 'Profile details are maintained by Admin.'}
          </p>
          {isSuper && <Button className="mt-3" variant="secondary" icon={Pencil} onClick={openProfile}>Edit profile</Button>}
        </Card>

        <Card title="Preferences" description="Defaults for the Daily Activity Entry screen" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Default activity tab" placeholder="Class" options={ACTIVITY_TYPES.map((a) => ({ value: a.key, label: a.label }))} value={draft.defaultTab} onChange={(e) => setDraft({ ...draft, defaultTab: e.target.value || 'class' })} />
            <RadioGroup label="Default Faculty in" value={draft.defaultFacultyIn} onChange={(v) => setDraft({ ...draft, defaultFacultyIn: v })} options={[{ value: 'Center', label: 'Center' }, { value: 'Outstation', label: 'College / OD' }]} />
          </div>
          <div className="mt-5 flex justify-end">
            <Button icon={Save} onClick={savePrefs}>
              Save preferences
            </Button>
          </div>
        </Card>

        {canChangePassword ? (
        <Card title="Change password" className="xl:col-span-2">
          <form onSubmit={changePassword} className="grid grid-cols-1 gap-4 sm:grid-cols-3" noValidate>
            <Input label="Current password" type="password" required autoComplete="current-password" value={pwd.current} error={pwdErrors.current} onChange={(e) => setPwd({ ...pwd, current: e.target.value })} />
            <Input label="New password" type="password" required autoComplete="new-password" value={pwd.next} error={pwdErrors.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} />
            <Input label="Confirm new password" type="password" required autoComplete="new-password" value={pwd.confirm} error={pwdErrors.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} />
            <div className="flex justify-end sm:col-span-3">
              <Button type="submit" icon={KeyRound} loading={savingPwd}>
                Change password
              </Button>
            </div>
          </form>
        </Card>
        ) : (
          <Card title="Password" className="xl:col-span-2">
            <p className="flex items-center gap-2 text-[13px] text-ink-600">
              <KeyRound className="size-4 text-ink-400" aria-hidden /> Passwords are changed by Admin only. Contact Admin to change your password.
            </p>
          </Card>
        )}

      </div>
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit my profile" size="lg"
        footer={<><Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button><Button loading={savingPf} onClick={saveMyProfile}>Save</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Name" required value={pf.name || ''} error={pfErr.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} />
          <Input label="Employee ID" inputMode="numeric" maxLength={10} value={pf.employeeId || ''} error={pfErr.employeeId} onChange={(e) => setPf({ ...pf, employeeId: e.target.value.replace(/\D/g, '') })} />
          <Input label="Phone (WhatsApp)" inputMode="tel" maxLength={15} value={pf.phone || ''} error={pfErr.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} />
          <Input label="Branch" value={pf.branch || ''} onChange={(e) => setPf({ ...pf, branch: e.target.value })} />
          <Input label="Personal email" type="email" value={pf.personalEmail || ''} error={pfErr.personalEmail} onChange={(e) => setPf({ ...pf, personalEmail: e.target.value })} />
          <Input label="Official email" type="email" value={pf.email || ''} error={pfErr.email} onChange={(e) => setPf({ ...pf, email: e.target.value })} hint="Sign-in and reset codes go to this email, so type it carefully" />
          <Input label="Current password (to confirm)" required type="password" autoComplete="current-password" className="sm:col-span-2" value={pf.currentPassword || ''} error={pfErr.currentPassword} onChange={(e) => setPf({ ...pf, currentPassword: e.target.value })} />
        </div>
      </Modal>
    </>
  );
}
