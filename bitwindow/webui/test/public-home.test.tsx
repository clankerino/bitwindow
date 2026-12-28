import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicHome } from '@/components/public-home';
import { failed, ready, show, type WalletState, walletState, wideScreen } from './public-screens';

const nav = vi.hoisted(() => ({ push: vi.fn() }));
const state = vi.hoisted(() => ({ wallet: null as unknown as WalletState }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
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

vi.mock('@/lib/wallet-hooks', async (actual) => ({
  ...(await actual<typeof import('@/lib/wallet-hooks')>()),
  useWalletBalance: () => state.wallet.balance,
  useWalletTransactions: () => state.wallet.transactions,
  useReceiveAddress: () => ({ ...state.wallet.address, next: state.wallet.next }),
}));

beforeEach(() => {
  state.wallet = walletState();
  nav.push.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const at = (daysAgo: number, hour = 10) => {
  const d = new Date();
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo, hour).getTime() / 1000);
};

describe('public home', () => {
  it('shows the balance, the other unit, the price and the unconfirmed amount', async () => {
    wideScreen(true);
    show(<PublicHome />);
    const hero = screen.getByRole('region', { name: 'Balance' });
    expect(hero.textContent).toMatch(/1\.5/);
    expect(hero.textContent).toMatch(/unconfirmed/);
    await waitFor(() => expect(hero.textContent).toMatch(/\$18\.21/));
  });

  it('links Send, Receive and Move', () => {
    wideScreen(true);
    show(<PublicHome />);
    expect(screen.getByRole('link', { name: 'Send' }).getAttribute('href')).toBe('/send');
    expect(screen.getByRole('link', { name: 'Receive' }).getAttribute('href')).toBe('/receive');
    expect(screen.getByRole('link', { name: 'Move' })).toBeTruthy();
    expect(screen.getByText('All Chains')).toBeTruthy();
  });

  it('shows a dash and the error when the balance read fails', () => {
    wideScreen(true);
    state.wallet.balance = failed('no peers');
    show(<PublicHome />);
    const hero = screen.getByRole('region', { name: 'Balance' });
    expect(hero.textContent).toContain('-');
    expect(hero.querySelector('[title]')?.getAttribute('title')).toContain('Could not read the balance');
  });

  it('shows the last activity beside the hero and opens a receipt', () => {
    wideScreen(true);
    state.wallet.transactions = ready([
      { txid: 'ab'.repeat(32), chain: 'l1', amountSats: 40_000n, blockHeight: 100, time: at(0) },
      { txid: 'cd'.repeat(32), chain: 'l1', amountSats: -9_000n, feeSats: 1_000n, time: at(0, 11) },
    ]);
    show(<PublicHome />);
    const card = screen.getByRole('region', { name: 'Activity' });
    expect(within(card).getByText('Pending')).toBeTruthy();
    expect(within(card).getByText('Today')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'See All ›' })).toBeTruthy();
    fireEvent.click(within(card).getByText('Received'));
    const receipt = screen.getByRole('region', { name: 'Receipt' });
    expect(within(receipt).getByText(/^Received /)).toBeTruthy();
    expect(within(receipt).getByText('History')).toBeTruthy();
    fireEvent.click(within(receipt).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('region', { name: 'Receipt' })).toBeNull();
  });

  it('shows the empty card', () => {
    wideScreen(true);
    show(<PublicHome />);
    expect(screen.getByText('No activity yet')).toBeTruthy();
  });
});
