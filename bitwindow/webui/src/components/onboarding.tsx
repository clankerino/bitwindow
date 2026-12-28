'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ArrowDownIcon, PlusIcon } from '@/components/icons';
import { errorText } from '@/components/l1-overview';
import { MnemonicGrid } from '@/components/mnemonic-grid';
import { ModernStep, StepButton, StepRow } from '@/components/modern-step';
import { FieldLabel, SecretInput, TextInput } from '@/components/ui';
import { browserSession } from '@/lib/browser-session';
import { publicMode } from '@/lib/mode';
import {
  confirmIndexes,
  createPath,
  passwordError,
  phraseWords,
  restorePath,
  unlockPath,
  welcomePath,
  wrongWord,
} from '@/lib/onboarding';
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

/** The first page of public mode with no wallet: create one, or restore one. */
export function WelcomePage() {
  const router = useRouter();
  return (
    <Gate want="none">
      <ModernStep
        title="Set Up Your Wallet"
        text="The keys stay in this browser. The server never sees them and holds no coins."
      >
        <StepRow
          icon={<PlusIcon size={18} />}
          title="Create a Wallet"
          subtitle="New recovery phrase in this browser"
          onClick={() => router.push(createPath)}
        />
        <StepRow
          icon={<ArrowDownIcon size={18} />}
          title="Restore a Wallet"
          subtitle="12 or 24 words"
          onClick={() => router.push(restorePath)}
        />
      </ModernStep>
    </Gate>
  );
}

type CreateStep = { step: 'password' } | { step: 'words'; mnemonic: string } | { step: 'confirm'; mnemonic: string };

/** Creates a wallet: a password, the 12 words, then a check of three of them. */
export function CreateWalletPage() {
  const router = useRouter();
  const [state, setState] = useState<CreateStep>({ step: 'password' });
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [indexes] = useState(() => confirmIndexes(12));
  const [answers, setAnswers] = useState(['', '', '']);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(walletErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (state.step === 'password') {
    const invalid = passwordError(password, repeat);
    return (
      <Gate want="none" stay={creating}>
        <ModernStep
          title="Choose a Password"
          text="The password seals the recovery phrase in this browser. You need it each time you open the wallet."
          onBack={() => router.replace(welcomePath)}
          error={error ?? (password && repeat ? invalid : null)}
          onSubmit={() => {
            if (!invalid) {
              setCreating(true);
              void run(async () => setState({ step: 'words', mnemonic: await browserSession().create(password) }));
            }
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
  if (state.step === 'words') {
    return (
      <ModernStep
        title="Write Down Your Recovery Phrase"
        text="These 12 words are the only way to get the coins back. Keep them on paper, away from this computer."
        onSubmit={() => setState({ step: 'confirm', mnemonic: state.mnemonic })}
        buttons={<StepButton type="submit">I Wrote Them Down</StepButton>}
      >
        <MnemonicGrid words={state.mnemonic.split(' ')} />
      </ModernStep>
    );
  }
  const filled = answers.every((a) => a.trim() !== '');
  return (
    <ModernStep
      title="Check Your Words"
      text="Type the words at these places in your recovery phrase."
      onBack={() => setState({ step: 'words', mnemonic: state.mnemonic })}
      error={error}
      onSubmit={() => {
        const wrong = wrongWord(state.mnemonic, indexes, answers);
        if (wrong !== null) {
          setError(`Word ${wrong + 1} does not match your recovery phrase`);
          return;
        }
        void run(async () => {
          await browserSession().unlock(password);
          router.replace('/');
        });
      }}
      buttons={
        <StepButton type="submit" busy={busy} disabled={!filled}>
          Open Wallet
        </StepButton>
      }
    >
      <div className="flex flex-col gap-3">
        {indexes.map((index, i) => (
          <div key={index}>
            <FieldLabel htmlFor={`word-${index}`}>{`Word ${index + 1}`}</FieldLabel>
            <TextInput
              id={`word-${index}`}
              autoCapitalize="none"
              value={answers[i]}
              onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))}
            />
          </div>
        ))}
      </div>
    </ModernStep>
  );
}

/** Restores a wallet from its recovery phrase. */
export function RestoreWalletPage() {
  const router = useRouter();
  const [count, setCount] = useState(12);
  const [words, setWords] = useState<string[]>(() => Array(12).fill(''));
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setWord = (index: number, value: string) => {
    const pasted = phraseWords(value);
    if (pasted.length === 12 || pasted.length === 24) {
      setCount(pasted.length);
      setWords(pasted);
      return;
    }
    setWords(words.map((w, i) => (i === index ? value.trim().toLowerCase() : w)));
  };
  const invalid = words.some((w) => w === '') ? 'Fill in every word' : passwordError(password, repeat);
  const other = count === 12 ? 24 : 12;
  return (
    <Gate want="none">
      <ModernStep
        title="Enter Your Recovery Phrase"
        text="Paste the whole phrase into the first box, or fill them one by one."
        onBack={() => router.replace(welcomePath)}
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
            Restore Wallet
          </StepButton>
        }
      >
        <MnemonicGrid fields={words} onChange={setWord} />
        <button
          type="button"
          className="mt-3 self-start text-[14px] font-semibold"
          onClick={() => {
            setCount(other);
            setWords(Array(other).fill(''));
          }}
        >
          {`Use ${other} Words`}
        </button>
        <div className="mt-4">
          <PasswordFields password={password} repeat={repeat} onPassword={setPassword} onRepeat={setRepeat} />
        </div>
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
          text="Nobody can open the wallet without its password. Wipe it from this browser, then restore it with the recovery phrase."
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
        text="Enter the password of the wallet in this browser."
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
