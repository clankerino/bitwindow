import { createRouterTransport } from '@connectrpc/connect';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicChainPage } from '@/components/public-thunder';
import { type BrowserSession, createBrowserSession } from '@/lib/browser-session';
import {
  balanceAfter,
  maxAfterFees,
  slowTime,
  thunderPanel,
  thunderPanelHref,
  withdrawalDuration,
} from '@/lib/public-thunder';
import { RpcProvider } from '@/lib/rpc';
import type { BrowserWalletStore, ChainId, Wallet, WalletTx } from '@/lib/wallet';
import { wideScreen } from './public-screens';

const nav = vi.hoisted(() => ({ params: '', push: vi.fn(), replace: vi.fn() }));
const holder = vi.hoisted(() => ({ session: null as BrowserSession | null }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn() }),
  usePathname: () => '/chain',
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

const coin = 100_000_000n;
const now = Math.floor(Date.now() / 1000);

function fakeWallet() {
  const balances: Record<ChainId, { confirmedSats: bigint; pendingSats: bigint }> = {
    l1: { confirmedSats: 2n * coin, pendingSats: 0n },
    thunder: { confirmedSats: coin, pendingSats: 5_000_000n },
  };
  const thunderTxs: WalletTx[] = [
    { txid: 'aa'.repeat(32), chain: 'thunder', amountSats: 30_000_000n, blockHeight: 10, time: now - 60 },
    { txid: 'bb'.repeat(32), chain: 'thunder', amountSats: -10_000_000n, time: now },
  ];
  const wallet: Wallet = {
    kind: 'browser',
    isUnlocked: () => true,
    balance: async (chain) => balances[chain],
    transactions: async (chain) => (chain === 'thunder' ? thunderTxs : []),
    receiveAddress: async (chain) => (chain === 'thunder' ? 'thunderaddress000111' : 'l1address000111222'),
    previewSend: async () => ({ feeSats: 1000n, totalSats: 0n, changeSats: 0n }),
    send: vi.fn(async () => 'cc'.repeat(32)),
    depositToSidechain: vi.fn(async () => 'dd'.repeat(32)),
    withdrawFromSidechain: vi.fn(async () => 'ee'.repeat(32)),
    signMessage: async () => '',
  };
  return wallet;
}

let wallet: Wallet;

beforeEach(async () => {
  nav.params = 'name=thunder';
  nav.push.mockReset();
  nav.replace.mockReset();
  wallet = fakeWallet();
  const store: BrowserWalletStore = {
    exists: async () => true,
    create: async () => ({ mnemonic: '' }),
    restore: async () => {},
    unlock: async () => wallet,
    lock: () => {},
    exportMnemonic: async () => '',
    wipe: async () => {},
  };
  const session = createBrowserSession(Promise.resolve(store));
  await session.load();
  await session.unlock('password1');
  holder.session = session;
});

afterEach(cleanup);

const transport = createRouterTransport(() => {});

function show() {
  return render(
    <RpcProvider transport={transport} bitwindowdTransport={transport}>
      <PublicChainPage />
    </RpcProvider>,
  );
}

describe('public thunder lib', () => {
  it('gives the time of a slow withdrawal from the vote threshold', () => {
    expect(withdrawalDuration(5)).toBe('60 to 100 minutes');
    expect(withdrawalDuration(6048)).toBe('6 to 12 weeks');
    expect(slowTime('signet')).toBe('In 60 to 100 minutes');
    expect(slowTime('ecash')).toBe('In 6 to 12 weeks');
  });

  it('reads the panel of the page from the query', () => {
    expect(thunderPanel('send')).toBe('send');
    expect(thunderPanel('withdraw')).toBeNull();
    expect(thunderPanelHref('move')).toBe('/chain?name=thunder&panel=move');
    expect(thunderPanelHref(null)).toBe('/chain?name=thunder');
  });

  it('keeps the fees out of the most that a payment sends', () => {
    expect(maxAfterFees(5000n, 1000n)).toBe(4000n);
    expect(maxAfterFees(500n, 1000n)).toBe(0n);
    expect(balanceAfter(5000n, 3000n, 1000n)).toBe(1000n);
    expect(balanceAfter(5000n, 4500n, 1000n)).toBeNull();
    expect(balanceAfter(5000n, null, 1000n)).toBeNull();
  });
});

describe('public thunder page', () => {
  it('shows the balance, the round actions, All Chains and the activity', async () => {
    wideScreen(true);
    show();
    const hero = screen.getByRole('region', { name: 'Balance' });
    expect(await within(hero).findByText('1.0000,0000 ECX')).toBeTruthy();
    expect(within(hero).getByText('0.0500,0000 ECX pending')).toBeTruthy();
    expect(await within(hero).findByText('3.0000,0000 ECX')).toBeTruthy();
    expect(within(hero).getByRole('link', { name: /All Chains/ }).getAttribute('href')).toBe('/sidechains');
    const activity = screen.getByRole('region', { name: 'Activity' });
    expect(await within(activity).findByText('Pending')).toBeTruthy();
    expect(within(activity).getByText('0 confirmations')).toBeTruthy();
    expect(within(activity).getByText('-0.1000,0000')).toBeTruthy();
    expect(within(activity).getByText('+0.3000,0000')).toBeTruthy();
    fireEvent.click(within(hero).getByRole('button', { name: 'Send' }));
    expect(nav.push).toHaveBeenCalledWith('/chain?name=thunder&panel=send');
  });

  it('sends Thunder coins from the Send panel', async () => {
    nav.params = 'name=thunder&panel=send';
    show();
    const panel = await screen.findByRole('region', { name: 'Send' });
    expect(within(panel).getByText('Fee')).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Amount'), { target: { value: '2' } });
    expect(await within(panel).findByText('You can send 0.9999,9000 ECX at most.')).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Amount'), { target: { value: '0.5' } });
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: 'friend' } });
    expect(within(panel).getByText('0.4999,9000 ECX')).toBeTruthy();
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Send' })));
    expect(wallet.send).toHaveBeenCalledWith('thunder', 'friend', 50_000_000n);
    expect(await screen.findByText('Sent 0.5000,0000 ECX to')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(nav.replace).toHaveBeenCalledWith('/chain?name=thunder');
  });

  it('shows a Thunder address in the Receive panel', async () => {
    nav.params = 'name=thunder&panel=receive';
    show();
    const panel = await screen.findByRole('region', { name: 'Receive' });
    expect(await within(panel).findByRole('button', { name: 'Copy the address' })).toBeTruthy();
    expect(within(panel).getByText('Send only Thunder coins to this address.')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'New Address' })).toBeTruthy();
  });

  it('withdraws to an own L1 address, and deposits after a change of direction', async () => {
    nav.params = 'name=thunder&panel=move';
    show();
    const panel = await screen.findByRole('region', { name: 'Move' });
    expect(within(panel).getByText('You cannot cancel a slow withdrawal.')).toBeTruthy();
    expect(within(panel).getByText('In 60 to 100 minutes')).toBeTruthy();
    expect(await within(panel).findByText('l1addr…111222')).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Amount'), { target: { value: '0.25' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Move' })));
    expect(wallet.withdrawFromSidechain).toHaveBeenCalledWith('thunder', 'l1address000111222', 25_000_000n, 1000n, 10_000n);
    expect(await screen.findByText('0.2500,0000 ECX is on the way to eCash')).toBeTruthy();
    expect(screen.getByText('In 60 to 100 minutes')).toBeTruthy();
  });

  it('deposits L1 coins to an own Thunder address', async () => {
    nav.params = 'name=thunder&panel=move';
    show();
    const panel = await screen.findByRole('region', { name: 'Move' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Change Direction' }));
    expect(within(panel).getByText('Thunder adds the coins after about 2 blocks.')).toBeTruthy();
    await waitFor(() => expect(within(panel).getByText('thunde…000111')).toBeTruthy());
    fireEvent.change(within(panel).getByLabelText('Amount'), { target: { value: '1' } });
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: 'Move' })));
    expect(wallet.depositToSidechain).toHaveBeenCalledWith(9, 'thunderaddress000111', coin, 1000n);
    expect(await screen.findByText('1.0000,0000 ECX is on the way to Thunder')).toBeTruthy();
    expect(screen.getByText('After about 2 blocks')).toBeTruthy();
  });

  it('has no page for another sidechain', () => {
    nav.params = 'name=bitnames';
    show();
    expect(screen.getByText('Not available here')).toBeTruthy();
  });
});
