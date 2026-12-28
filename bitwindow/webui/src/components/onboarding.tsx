'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ArrowDownIcon, CopyIcon, FileTextIcon, PlusIcon, RestartIcon, StackIcon } from '@/components/icons';
import { errorText } from '@/components/l1-overview';
import { MnemonicGrid } from '@/components/mnemonic-grid';
import { ModernStep, StepButton, StepRoundButton, StepRow, StepStatus } from '@/components/modern-step';
import { Select } from '@/components/news-parts';
import { FieldLabel, SecretInput } from '@/components/ui';
import { browserSession } from '@/lib/browser-session';
import { publicMode } from '@/lib/mode';
import {
  createPath,
  importStatus,
  importValid,
  newPhrase,
  passwordError,
  phraseWords,
  reenterMatches,
  reenterStatus,
  restorePath,
  spreadImport,
  spreadReenter,
  unlockPath,
  welcomePath,
  wordCounts,
} from '@/lib/onboarding';
import { usePhone } from '@/lib/phone';
import { useBrowserState } from '@/lib/wallet-hooks';
import { WrongPassword } from '@/lib/wallet';

/** The text of a wallet error. */
export function walletErrorText(err: unknown): string {
  return err instanceof WrongPassword ? 'Wrong password' : errorText(err);
}

type Want = 'none' | 'locked';

/**
 * Shows children while the browser wallet is in the state that the page wants, and moves on in other states. stay
 * keeps the page while it changes the state itself.
 */
function Gate({ want, stay = false, children }: { want: Want; stay?: boolean; children: ReactNode }) {
  const router = useRouter();
  const state = useBrowserState();
  const target = stay
    ? null
    : !publicMode
    ? '/'
    : state.kind === 'unlocked'
      ? '/'
      : state.kind === 'none' && want !== 'none'
        ? welcomePath
        : state.kind === 'locked' && want !== 'locked'
          ? unlockPath
          : null;
  useEffect(() => {
    if (target) {
      router.replace(target);
    }
  }, [target, router]);
  if (state.kind === 'error') {
    return <ModernStep title="BitWindow" error={state.message} />;
  }
  if (target || state.kind === 'loading') {
    return <div className="min-h-dvh bg-canvas" />;
  }
  return children;
}

function PasswordFields({
  password,
  repeat,
  onPassword,
  onRepeat,
}: {
  password: string;
  repeat: string;
  onPassword: (v: string) => void;
  onRepeat: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <FieldLabel htmlFor="new-password">Password</FieldLabel>
        <SecretInput
          id="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
        />
      </div>
      <div>
        <FieldLabel htmlFor="repeat-password">Repeat password</FieldLabel>
        <SecretInput
          id="repeat-password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => onRepeat(e.target.value)}
        />
      </div>
    </div>
  );
}

/** The first page of public mode with no wallet: create one, or paste a seed phrase. */
export function WelcomePage() {
  const router = useRouter();
  const phone = usePhone();
  return (
    <Gate want="none">
      <ModernStep title="Set Up Your Wallet">
        <StepRow
          icon={<PlusIcon size={18} />}
          title="Create a Wallet"
          subtitle={`New seed phrase on this ${phone ? 'phone' : 'computer'}`}
          onClick={() => router.push(createPath)}
        />
        <StepRow
          icon={<ArrowDownIcon size={18} />}
          title="Paste a Seed Phrase"
          subtitle="12 or 24 words"
          onClick={() => router.push(restorePath)}
        />
      </ModernStep>
    </Gate>
  );
}

/** Seals the phrase with a new password and opens the wallet. */
function PasswordStep({ words, onBack }: { words: string[]; onBack: () => void }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = passwordError(password, repeat);
  return (
    <Gate want="none" stay={busy}>
      <ModernStep
        title="Choose a Password"
        text="The password seals the seed phrase in this browser. You need it each time you open the wallet."
        onBack={onBack}
        locked={busy}
        error={error ?? (password && repeat ? invalid : null)}
        onSubmit={() => {
          if (invalid) {
            return;
          }
          setBusy(true);
          setError(null);
          browserSession()
            .restore(words.join(' '), password)
            .then(() => router.replace('/'))
            .catch((err: unknown) => {
              setError(walletErrorText(err));
              setBusy(false);
            });
        }}
        buttons={
          <StepButton type="submit" busy={busy} disabled={invalid !== null}>
            Create Wallet
          </StepButton>
        }
      >
        <PasswordFields password={password} repeat={repeat} onPassword={setPassword} onRepeat={setRepeat} />
      </ModernStep>
    </Gate>
  );
}

type CreateStep = 'words' | 'reenter' | 'password';

/** Creates a wallet: the seed phrase, a check of the written words, then a password. */
export function CreateWalletPage() {
  const router = useRouter();
  const [step, setStep] = useState<CreateStep>('words');
  const [words, setWords] = useState(() => newPhrase(12));
  const [reentered, setReentered] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const other = words.length === 12 ? 24 : 12;

  if (step === 'password') {
    return <PasswordStep words={words} onBack={() => setStep(checked ? 'reenter' : 'words')} />;
  }
  if (step === 'reenter') {
    const filled = reentered.some((w) => w.trim() !== '');
    return (
      <Gate want="none">
        <ModernStep
          title="Re-enter Your Words"
          text="Paste the whole phrase into the first box, or type them one by one."
          onBack={() => setStep('words')}
          buttons={
            <StepButton
              disabled={!filled || !reenterMatches(words, reentered)}
              onClick={() => {
                setChecked(true);
                setStep('password');
              }}
            >
              Continue
            </StepButton>
          }
        >
          <MnemonicGrid
            fields={reentered}
            onChange={(i, value) => setReentered(spreadReenter(reentered, i, value))}
          />
          <div className="mt-3">
            <StepStatus {...reenterStatus(words, reentered)} />
          </div>
        </ModernStep>
      </Gate>
    );
  }
  return (
    <Gate want="none">
      <ModernStep
        title="Write Down Your Seed Phrase"
        onBack={() => router.replace(welcomePath)}
        error={error}
        actions={
          <StepRoundButton
            label="Copy Mnemonic for Backup"
            onClick={() => {
              navigator.clipboard.writeText(words.join(' ')).catch((err: unknown) => setError(errorText(err)));
            }}
          >
            <CopyIcon size={18} />
          </StepRoundButton>
        }
        buttons={
          <>
            <StepButton
              onClick={() => {
                setReentered(Array<string>(words.length).fill(''));
                setStep('reenter');
              }}
            >
              Re-enter Words
            </StepButton>
            <StepButton
              secondary
              onClick={() => {
                setChecked(false);
                setStep('password');
              }}
            >
              Continue Without Backup
            </StepButton>
          </>
        }
      >
        <MnemonicGrid words={words} />
        <div className="h-2" />
        <StepRow
          icon={<RestartIcon size={18} />}
          title="Generate Random"
          subtitle="New words from this device"
          onClick={() => setWords(newPhrase(words.length === 24 ? 24 : 12))}
        />
        <StepRow
          icon={<StackIcon size={18} />}
          title={`Use ${other} Words`}
          onClick={() => setWords(newPhrase(other))}
        />
      </ModernStep>
    </Gate>
  );
}

/** Restores a wallet from a pasted seed phrase, then seals it with a password. */
export function RestoreWalletPage() {
  const router = useRouter();
  const [fields, setFields] = useState<string[]>(() => Array<string>(12).fill(''));
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState(false);
  const spread = (index: number, value: string) => {
    const next = spreadImport(fields, index, value);
    setFields(next.fields);
    setPasteError(next.pasteError);
  };
  if (password) {
    return <PasswordStep words={phraseWords(fields.join(' '))} onBack={() => setPassword(false)} />;
  }
  return (
    <Gate want="none">
      <ModernStep
        title="Enter Your Seed Phrase"
        text="Paste the whole phrase into the first box, or fill them one by one."
        onBack={() => router.replace(welcomePath)}
        error={error}
        buttons={
          <StepButton disabled={!importValid(fields)} onClick={() => setPassword(true)}>
            Continue
          </StepButton>
        }
      >
        <Select
          label="Word Count"
          value={fields.length}
          options={wordCounts.map((count) => ({ value: count, label: `${count} Words` }))}
          onChange={(count) => {
            setPasteError(null);
            setFields(Array.from({ length: count }, (_, i) => fields[i] ?? ''));
          }}
        />
        <div className="h-2" />
        <MnemonicGrid fields={fields} onChange={spread} />
        <div className="mt-3">
          <StepStatus {...importStatus(fields, pasteError)} />
        </div>
        <div className="h-1" />
        <StepRow
          icon={<FileTextIcon size={18} />}
          title="Paste from Clipboard"
          onClick={() => {
            navigator.clipboard
              .readText()
              .then((text) => {
                if (text.trim() === '') {
                  setError('Clipboard is empty');
                  return;
                }
                setError(null);
                spread(0, text);
              })
              .catch((err: unknown) => setError(errorText(err)));
          }}
        />
      </ModernStep>
    </Gate>
  );
}

/** Unlocks the wallet of this browser. Forgot shows the way to wipe it. */
export function UnlockPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    action()
      .catch((err: unknown) => setError(walletErrorText(err)))
      .finally(() => setBusy(false));
  };
  if (forgot) {
    return (
      <Gate want="locked">
        <ModernStep
          title="Wipe This Wallet?"
          text="Nobody can open the wallet without its password. Wipe it from this browser, then paste its seed phrase again."
          onBack={() => setForgot(false)}
          error={error}
          buttons={
            <StepButton busy={busy} onClick={() => run(() => browserSession().wipe())}>
              Wipe Wallet
            </StepButton>
          }
        />
      </Gate>
    );
  }
  return (
    <Gate want="locked">
      <ModernStep
        title="Unlock Your Wallet"
        error={error}
        onSubmit={() =>
          run(async () => {
            await browserSession().unlock(password);
            router.replace('/');
          })
        }
        buttons={
          <>
            <StepButton type="submit" busy={busy} disabled={password === ''}>
              Unlock
            </StepButton>
            <StepButton secondary onClick={() => setForgot(true)}>
              Forgot Password
            </StepButton>
          </>
        }
      >
        <FieldLabel htmlFor="unlock-password">Password</FieldLabel>
        <SecretInput
          id="unlock-password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </ModernStep>
    </Gate>
  );
}
