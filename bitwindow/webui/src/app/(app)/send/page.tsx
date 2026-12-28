import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SendPage } from '@/components/send';
import { PageColumn, SendCard } from '@/components/wallet-pages';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Send · BitWindow' };

export default function Page() {
  if (publicMode) {
    return (
      <PageColumn>
        <SendCard chain="l1" title="Send" />
      </PageColumn>
    );
  }
  return (
    <Suspense>
      <SendPage />
    </Suspense>
  );
}
