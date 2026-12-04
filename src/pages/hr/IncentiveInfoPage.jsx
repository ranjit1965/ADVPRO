import PageHeader from '../../components/ui/PageHeader';
import IncentiveInfo from '../../components/incentive/IncentiveInfo';
import { useAuth } from '../../context/AuthContext';

/** v91: HR / MIS menu > Incentive Info: photos and files shared by MIS and HR; every role sees them, MIS and HR add them. */
export default function IncentiveInfoPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader title="Incentive Info" breadcrumb={[{ label: 'HR' }, { label: 'Incentive Info' }]} description="Incentive details shared by MIS and HR." />
      <IncentiveInfo canUpload={['MIS', 'HR', 'ADMIN', 'MANAGER'].includes(user.role)} showEmpty />
    </>
  );
}
