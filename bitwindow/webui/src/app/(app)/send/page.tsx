import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PublicSend } from '@/components/public-send';
import { SendPage } from '@/components/send';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Send · BitWindow' };

export default function Page() {
  if (publicMode) {
    return <PublicSend />;
  }
  return (
    <Suspense>
      <SendPage />
    </Suspense>
  );
}
