import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicReceive } from '@/components/public-receive';
import { clipboard, failed, show, type WalletState, walletState, wideScreen } from './public-screens';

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

const address = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';

describe('public receive', () => {
  it('shows the address as a QR code with its type and the request row', () => {
    wideScreen(true);
    show(<PublicReceive />);
    const panel = screen.getByRole('region', { name: 'Receive' });
    expect(within(panel).getByText(address)).toBeTruthy();
    expect(within(panel).getByText('Address Type')).toBeTruthy();
    expect(within(panel).getByText('Native SegWit')).toBeTruthy();
    expect(within(panel).getByText('Payment Request')).toBeTruthy();
  });

  it('copies the address and asks for a new one', async () => {
    wideScreen(true);
    const writeText = clipboard();
    show(<PublicReceive />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy' })));
    expect(writeText).toHaveBeenCalledWith(address);
    expect(screen.getByText('Address copied to clipboard')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New Address' }));
    expect(state.wallet.next).toHaveBeenCalled();
  });

  it('builds a payment request from the amount', async () => {
    wideScreen(true);
    const writeText = clipboard();
    show(<PublicReceive />);
    fireEvent.click(screen.getByText('Payment Request'));
    const panel = screen.getByRole('region', { name: 'Payment Request' });
    expect(within(panel).getByRole('button', { name: 'Copy' })).toHaveProperty('disabled', true);
    fireEvent.change(within(panel).getByLabelText(/^Amount/), { target: { value: '0.5' } });
    expect(within(panel).getByText(`bitcoin:${address}?amount=0.5`)).toBeTruthy();
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Copy' })));
    expect(writeText).toHaveBeenCalledWith(`bitcoin:${address}?amount=0.5`);
    expect(screen.getByText('Payment request copied to clipboard')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('region', { name: 'Receive' })).toBeTruthy();
  });

  it('shows the address type choice', () => {
    wideScreen(true);
    show(<PublicReceive />);
    fireEvent.click(screen.getByText('Address Type'));
    expect(screen.getByRole('option', { name: /Native SegWit/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('region', { name: 'Receive' })).toBeTruthy();
  });

  it('offers a new address when the read fails', () => {
    wideScreen(true);
    state.wallet.address = failed('locked');
    show(<PublicReceive />);
    expect(screen.getByText(/locked/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Generate New Address' }));
    expect(state.wallet.next).toHaveBeenCalled();
  });

  it('goes home on close', () => {
    wideScreen(true);
    show(<PublicReceive />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(nav.push).toHaveBeenCalledWith('/');
  });
});
