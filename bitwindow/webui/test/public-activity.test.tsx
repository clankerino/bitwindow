import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicActivity } from '@/components/public-activity';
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

const rows = () => [
  { txid: 'aa'.repeat(32), chain: 'l1' as const, amountSats: 40_000n, blockHeight: 100, time: at(0) },
  { txid: 'bb'.repeat(32), chain: 'l1' as const, amountSats: -21_000n, feeSats: 1_000n, blockHeight: 90, time: at(1) },
  { txid: 'cc'.repeat(32), chain: 'l1' as const, amountSats: 7_000n, time: at(0, 11) },
];

describe('public activity', () => {
  it('lists every row under its heading', () => {
    wideScreen(true);
    state.wallet.transactions = ready(rows());
    show(<PublicActivity />);
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeTruthy();
    for (const heading of ['Pending', 'Today', 'Yesterday']) {
      expect(screen.getByText(heading)).toBeTruthy();
    }
    expect(screen.getAllByText('Received')).toHaveLength(2);
  });

  it('searches by txid and shows no match text', () => {
    wideScreen(true);
    state.wallet.transactions = ready(rows());
    show(<PublicActivity />);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    const search = screen.getByLabelText('Search activity');
    fireEvent.change(search, { target: { value: 'bbbb' } });
    expect(screen.getByText('Sent')).toBeTruthy();
    expect(screen.queryByText('Received')).toBeNull();
    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByText('No activity matches')).toBeTruthy();
  });

  it('filters by type with a pill that clears it', () => {
    wideScreen(true);
    state.wallet.transactions = ready(rows());
    show(<PublicActivity />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Sent/ }));
    expect(screen.queryByText('Received')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Sent' }));
    expect(screen.getAllByText('Received')).toHaveLength(2);
  });

  it('shows the wallet summary beside the list', () => {
    wideScreen(true);
    show(<PublicActivity />);
    expect(screen.getByText('Your Wallet')).toBeTruthy();
    expect(screen.getByText('Unconfirmed')).toBeTruthy();
    expect(screen.getByText('No activity yet')).toBeTruthy();
  });

  it('opens the wallet summary from the menu on a narrow screen', () => {
    wideScreen(false);
    show(<PublicActivity />);
    expect(screen.queryByText('Unconfirmed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Your Wallet' }));
    expect(screen.getByText('Unconfirmed')).toBeTruthy();
  });

  it('opens a receipt with the fee and the wait for a block', () => {
    wideScreen(true);
    state.wallet.transactions = ready(rows());
    show(<PublicActivity />);
    fireEvent.click(screen.getByText('Sent'));
    const receipt = screen.getByRole('region', { name: 'Receipt' });
    expect(within(receipt).getByText(/^Sent /)).toBeTruthy();
    expect(within(receipt).getByText('Fee')).toBeTruthy();
    expect(within(receipt).getByText('Block')).toBeTruthy();
  });

  it('shows the read error', () => {
    wideScreen(true);
    state.wallet.transactions = failed('no peers');
    show(<PublicActivity />);
    expect(screen.getByRole('alert').textContent).toContain('no peers');
  });
});
