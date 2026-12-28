import type { Metadata } from 'next';
import { WelcomePage } from '@/components/onboarding';

export const metadata: Metadata = { title: 'Welcome · BitWindow' };

export default function Page() {
  return <WelcomePage />;
}
