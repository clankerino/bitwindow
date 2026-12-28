import type { Metadata } from 'next';
import { CreateWalletPage } from '@/components/onboarding';

export const metadata: Metadata = { title: 'Create wallet · BitWindow' };

export default function Page() {
  return <CreateWalletPage />;
}
