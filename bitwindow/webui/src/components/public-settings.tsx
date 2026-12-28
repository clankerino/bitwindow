'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MnemonicGrid } from '@/components/mnemonic-grid';
import { walletErrorText } from '@/components/onboarding';
import { SettingsAppearance } from '@/components/settings-appearance';
import { Button, Card, FieldLabel, InlineError, SecretInput } from '@/components/ui';
import { PageColumn } from '@/components/wallet-pages';
import { browserSession } from '@/lib/browser-session';
import { unlockPath, welcomePath } from '@/lib/onboarding';

type Task = 'export' | 'wipe';

/** Lock, export and wipe of the wallet in this browser. Export and wipe ask for the password. */
export function BrowserWalletSettings() {
  const router = useRouter();
  const [task, setTask] = useState<Task | null>(null);
  const [password, setPassword] = useState('');
  const [words, setWords] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = (next: Task | null) => {
    setTask(next);
    setPassword('');
    setWords(null);
    setError(null);
  };
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const mnemonic = await browserSession().exportMnemonic(password);
      if (task === 'export') {
        setWords(mnemonic.split(' '));
      } else {
        await browserSession().wipe();
        router.replace(welcomePath);
      }
    } catch (err) {
      setError(walletErrorText(err));
    } finally {
      setPassword('');
      setBusy(false);
    }
  };
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-[18px] font-semibold">Browser Wallet</h2>
      <p className="text-[14px] text-ink-2">
        The recovery phrase is sealed with your password in this browser only. Wipe removes it from this browser.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            browserSession().lock();
            router.replace(unlockPath);
          }}
        >
          Lock Wallet
        </Button>
        <Button variant="secondary" onClick={() => open(task === 'export' ? null : 'export')}>
          Show Recovery Phrase
        </Button>
        <Button variant="secondary" className="text-negative" onClick={() => open(task === 'wipe' ? null : 'wipe')}>
          Wipe Wallet
        </Button>
      </div>
      {task && !words && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          {task === 'wipe' && (
            <p className="text-[14px]">Write down the recovery phrase first. Without it the coins are lost.</p>
          )}
          <div>
            <FieldLabel htmlFor="settings-password">Password</FieldLabel>
            <SecretInput
              id="settings-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <InlineError>{error}</InlineError>}
          <Button type="submit" variant={task === 'wipe' ? 'danger' : 'primary'} busy={busy} disabled={password === ''}>
            {task === 'wipe' ? 'Wipe Wallet' : 'Show Recovery Phrase'}
          </Button>
        </form>
      )}
      {words && (
        <div className="flex flex-col gap-3">
          <MnemonicGrid words={words} />
          <Button variant="secondary" onClick={() => open(null)}>
            Hide
          </Button>
        </div>
      )}
    </Card>
  );
}

/** The settings of public mode: the look, and the wallet of this browser. */
export function PublicSettings() {
  return (
    <PageColumn>
      <h1 className="text-[28px] font-normal">Settings</h1>
      <Card className="p-5">
        <SettingsAppearance />
      </Card>
      <BrowserWalletSettings />
    </PageColumn>
  );
}
