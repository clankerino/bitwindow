import type { Metadata } from 'next';
import { PublicReceive } from '@/components/public-receive';
import { ReceivePage } from '@/components/receive';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Receive · BitWindow' };

export default function Page() {
  if (publicMode) {
    return <PublicReceive />;
  }
  return <ReceivePage />;
}
