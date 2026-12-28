import { Suspense } from 'react';
import { L1Overview } from '@/components/l1-overview';
import { PublicActivity } from '@/components/public-activity';
import { publicMode } from '@/lib/mode';

export default function WalletPage() {
  if (publicMode) {
    return <PublicActivity />;
  }
  return (
    <Suspense>
      <L1Overview />
    </Suspense>
  );
}
