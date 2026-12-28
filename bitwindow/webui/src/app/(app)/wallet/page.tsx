import { Suspense } from 'react';
import { L1Overview } from '@/components/l1-overview';
import { ActivityCard, PageColumn } from '@/components/wallet-pages';
import { publicMode } from '@/lib/mode';

export default function WalletPage() {
  if (publicMode) {
    return (
      <PageColumn>
        <ActivityCard chain="l1" title="Activity" />
      </PageColumn>
    );
  }
  return (
    <Suspense>
      <L1Overview />
    </Suspense>
  );
}
