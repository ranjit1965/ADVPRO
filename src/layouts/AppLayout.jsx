import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import Header from '../components/layout/Header';
import ErrorBoundary from '../components/ErrorBoundary';
import { ClaimWatcher } from '../components/incentive/Claims';
import BatchEndedPopup from '../components/dashboard/BatchEndedPopup';
import CelebrationReminder from '../components/dashboard/CelebrationReminder';
import { HR_ROLES, getEntryGaps } from '../services/api';
import { formatDate } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { cn } from '../utils/cn';
import { usePersistentState } from '../hooks/usePersistentState';

export default function AppLayout() {
  const [collapsed, setCollapsed] = usePersistentState('der.sidebarCollapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { logout, user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => setMobileOpen(false), [pathname]);

  const handleLogout = async () => {
    // v110: biometric hours are longer than the entries (e.g. in 09:30, out 21:00, entries only until 20:00): ask for proper entries
    let gaps = [];
    try { gaps = (await getEntryGaps()) || []; } catch { /* the reminder is optional */ }
    if (gaps.length) {
      const stay = await confirm({
        title: 'Complete your daily entries',
        message: `The biometric file shows more time than you entered on: ${gaps.map((g) => `${formatDate(g.date)} (punch-out ${g.bioOut || '-'}, last entry ${g.entryEnd || '-'})`).join('; ')}. Please enter these dates properly.`,
        confirmLabel: 'Logout anyway',
      });
      if (!stay) return;
    }
    const ok = gaps.length || await confirm({ title: 'Exit application', message: 'Do you want to log out of Daily Entry Report?', confirmLabel: 'Logout' });
    if (!ok) return;
    await logout();
    toast.info('You have been logged out.');
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen">
      <ClaimWatcher />
      {HR_ROLES.includes(user?.role) && <CelebrationReminder />}
      {['MIS', 'ADMIN', 'MANAGER'].includes(user?.role) && <BatchEndedPopup />}
      <Sidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed((c) => !c)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} onLogout={handleLogout} />
      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200 print:!pl-0', collapsed ? 'lg:pl-[72px]' : 'lg:pl-64')}>
        <Header onOpenMobile={() => setMobileOpen(true)} onLogout={handleLogout} />
        <main className="print-full mx-auto w-full max-w-[1400px] 2xl:max-w-[1680px] 3xl:max-w-[1900px] 4xl:max-w-[2200px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
