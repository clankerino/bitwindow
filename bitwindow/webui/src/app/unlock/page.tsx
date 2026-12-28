import type { Metadata } from 'next';
import { UnlockPage } from '@/components/onboarding';

export const metadata: Metadata = { title: 'Unlock · BitWindow' };

export default function Page() {
  return <UnlockPage />;
}
