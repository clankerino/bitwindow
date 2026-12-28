import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateWalletPage, RestoreWalletPage, UnlockPage, WelcomePage } from '@/components/onboarding';
import { Shell } from '@/components/shell';
import { OrchestratorService } from '@/gen/orchestrator/v1/orchestrator_pb';
import { type BrowserSession, createBrowserSession } from '@/lib/browser-session';
import { RpcProvider } from '@/lib/rpc';
import { createBrowserWalletStore, walletNetwork } from '@/lib/wallet';
import { FakeChain, testMnemonic } from './wallet-chain';

const nav = vi.hoisted(() => ({ path: '/', params: '', push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
const holder = vi.hoisted(() => ({ session: null as BrowserSession | null }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: nav.back }),
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.params),
}));

vi.mock('@/lib/mode', async (actual) => {
  const mode = await actual<typeof import('@/lib/mode')>();
  return {
    ...mode,
    appMode: 'public',
    publicMode: true,
    walletNetworkName: 'signet',
    pageInMode: (path: string) => mode.pageInMode(path, 'public'),
    chainInMode: (name: string) => mode.chainInMode(name, 'public'),
  };
});

vi.mock('@/lib/browser-session', async (actual) => ({
  ...(await actual<typeof import('@/lib/browser-session')>()),
  browserSession: () => holder.session,
}));

const transport = createRouterTransport(({ service }) => {
  service(OrchestratorService, {
    getSyncStatus: () => {
      throw new ConnectError('refused', Code.PermissionDenied);
    },
  });
});

async function newSession() {
  const session = createBrowserSession(
    Promise.resolve(
      createBrowserWalletStore({
        network: walletNetwork('signet'),
        source: new FakeChain(),
        activeSlots: async () => [9],
        idb: new IDBFactory(),
        iterations: 1000,
      }),
    ),
  );
  await session.load();
  holder.session = session;
  return session;
}

function show(page: React.ReactNode) {
  return render(
    <RpcProvider transport={transport} bitwindowdTransport={transport}>
      {page}
    </RpcProvider>,
  );
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  nav.push.mockClear();
  nav.replace.mockClear();
});

describe('public onboarding', () => {
  it('offers create and restore when the browser has no wallet', async () => {
    await newSession();
    show(<WelcomePage />);
    fireEvent.click(await screen.findByRole('button', { name: /Create a Wallet/ }));
    expect(nav.push).toHaveBeenCalledWith('/welcome/create');
    fireEvent.click(screen.getByRole('button', { name: /Restore a Wallet/ }));
    expect(nav.push).toHaveBeenCalledWith('/welcome/restore');
  });

  it('creates a wallet, shows the 12 words and opens it after a check of three words', async () => {
    const session = await newSession();
    show(<CreateWalletPage />);
    type('Password', 'password1');
    type('Repeat password', 'password2');
    expect(await screen.findByText('The passwords are not the same')).toBeTruthy();
    type('Repeat password', 'password1');
    fireEvent.click(screen.getByRole('button', { name: 'Create Wallet' }));
    await screen.findByText('Write Down Your Recovery Phrase');
    const mnemonic = await session.exportMnemonic('password1');
    const words = mnemonic.split(' ');
    for (const w of words) {
      expect(screen.getAllByText(w).length).toBeGreaterThan(0);
    }
    expect(session.state().kind).toBe('locked');
    expect(nav.replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'I Wrote Them Down' }));
    const fields = await screen.findAllByLabelText(/^Word \d+$/);
    expect(fields).toHaveLength(3);
    for (const field of fields) {
      fireEvent.change(field, { target: { value: 'wrong' } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Open Wallet' }));
    expect(await screen.findByText(/does not match your recovery phrase/)).toBeTruthy();
    for (const field of fields) {
      const n = Number((field.getAttribute('id') ?? '').replace('word-', ''));
      fireEvent.change(field, { target: { value: words[n] } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Open Wallet' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/'));
    expect(session.state().kind).toBe('unlocked');
  });

  it('restores a pasted phrase', async () => {
    const session = await newSession();
    show(<RestoreWalletPage />);
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: testMnemonic } });
    type('Password', 'password1');
    type('Repeat password', 'password1');
    fireEvent.click(screen.getByRole('button', { name: 'Restore Wallet' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/'));
    expect(await session.exportMnemonic('password1')).toBe(testMnemonic);
  });

  it('unlocks with the password, and shows a wrong password', async () => {
    const session = await newSession();
    await session.restore(testMnemonic, 'password1');
    session.lock();
    show(<UnlockPage />);
    type('Password', 'nope');
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('Wrong password')).toBeTruthy();
    type('Password', 'password1');
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(session.state().kind).toBe('unlocked'));
    expect(nav.replace).toHaveBeenCalledWith('/');
  });

  it('wipes a wallet whose password is lost', async () => {
    const session = await newSession();
    await session.restore(testMnemonic, 'password1');
    session.lock();
    show(<UnlockPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot Password' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Wipe Wallet' }));
    await waitFor(() => expect(session.state().kind).toBe('none'));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/welcome'));
  });
});

describe('public shell', () => {
  it('sends a browser with no wallet to the welcome page, and a locked one to unlock', async () => {
    const session = await newSession();
    nav.path = '/';
    show(<Shell>page</Shell>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/welcome'));
    await session.restore(testMnemonic, 'password1');
    act(() => session.lock());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/unlock'));
    expect(screen.queryByText('page')).toBeNull();
  });

  it('shows the pages of public mode with Thunder in the nav, and hides the node pages', async () => {
    const session = await newSession();
    await session.restore(testMnemonic, 'password1');
    nav.path = '/';
    const view = show(<Shell>page</Shell>);
    const sideNav = await screen.findByRole('navigation', { name: 'Chains' });
    expect((await within(sideNav).findByRole('link', { name: 'Thunder' })).getAttribute('href')).toBe('/chain?name=thunder');
    expect(screen.getByText('page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
    nav.path = '/mining';
    view.rerender(
      <RpcProvider transport={transport} bitwindowdTransport={transport}>
        <Shell>page</Shell>
      </RpcProvider>,
    );
    expect(await screen.findByText('Not available here')).toBeTruthy();
    expect(screen.queryByText('page')).toBeNull();
  });
});
