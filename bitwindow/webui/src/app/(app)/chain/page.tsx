import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChainPage } from '@/components/chain';
import { PublicChainPage } from '@/components/public-thunder';
import { publicMode } from '@/lib/mode';

export const metadata: Metadata = { title: 'Sidechain · BitWindow' };

export default function Page() {
  return <Suspense>{publicMode ? <PublicChainPage /> : <ChainPage />}</Suspense>;
}
