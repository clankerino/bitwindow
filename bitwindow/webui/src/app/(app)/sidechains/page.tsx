import type { Metadata } from 'next';
import { PublicMove } from '@/components/public-move';
import { SidechainsPage } from '@/components/sidechains';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Sidechains · BitWindow' };

export default function Page() {
  if (publicMode) {
    return <PublicMove />;
  }
  return <SidechainsPage />;
}
