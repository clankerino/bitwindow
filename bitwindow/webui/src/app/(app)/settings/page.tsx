import { Suspense } from 'react';
import { PublicSettings } from '@/components/public-settings';
import { Settings } from '@/components/settings';
import { publicMode } from '@/lib/mode';

export default function SettingsPage() {
  if (publicMode) {
    return <PublicSettings />;
  }
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}
