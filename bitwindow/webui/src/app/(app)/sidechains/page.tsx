import type { Metadata } from 'next';
import { SidechainsPage } from '@/components/sidechains';
import { DepositCard, PageColumn } from '@/components/wallet-pages';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Sidechains · BitWindow' };

export default function Page() {
  if (publicMode) {
    return (
      <PageColumn>
        <DepositCard />
      </PageColumn>
    );
  }
  return <SidechainsPage />;
}
