import type { Metadata } from 'next';
import { ReceivePage } from '@/components/receive';
import { PageColumn, ReceiveCard } from '@/components/wallet-pages';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Receive · BitWindow' };

export default function Page() {
  if (publicMode) {
    return (
      <PageColumn>
        <ReceiveCard chain="l1" title="Receive" />
      </PageColumn>
    );
  }
  return <ReceivePage />;
}
