import type { Metadata } from 'next';
import { RestoreWalletPage } from '@/components/onboarding';

export const metadata: Metadata = { title: 'Restore wallet · BitWindow' };

export default function Page() {
  return <RestoreWalletPage />;
}
