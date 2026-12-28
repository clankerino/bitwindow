import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicMove } from '@/components/public-move';
import { AddressService } from '@/gen/orchestrator/v1/address_pb';
import { depositTxVBytes, maxDepositSats, maxWithdrawSats } from '@/lib/public-send';
import { RpcProvider } from '@/lib/rpc';
import type { Wallet } from '@/lib/wallet';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
const fake = vi.hoisted(() => ({ wallet: null as unknown, refresh: vi.fn(async () => {}) }));

vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/sidechains',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/mode', async (actual) => {
  const mode = await actual<typeof import('@/lib/mode')>();
  return { ...mode, appMode: 'public', publicMode: true, walletNetworkName: 'signet' };
});

const thunderAddress = 'Lk2pGBaadN6J9e2qy7f3yQhQfuMa3UhBzp';
const l1Address = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';

vi.mock('@/lib/wallet-hooks', () => ({
  useWallet: () => fake.wallet,
  useWalletBalance: (chain: string) => ({
    data: { confirmedSats: chain === 'l1' ? 1_000_000n : 500_000n, pendingSats: 0n },
  }),
  useRefreshWallet: () => fake.refresh,
  useReceiveAddress: (chain: string) => ({
    data: chain === 'thunder' ? thunderAddress : l1Address,
    isPending: false,
    error: null,
    next: vi.fn(),
  }),
}));

const txid = 'cd'.repeat(32);

function fakeWallet() {
  const wallet = {
    kind: 'browser',
    depositToSidechain: vi.fn(async () => txid),
    withdrawFromSidechain: vi.fn(async () => txid),
  };
  fake.wallet = wallet as unknown as Wallet;
  return wallet;
}

function show(rate: number | null) {
  const transport = createRouterTransport(({ service }) => {
    service(AddressService, {
      getFeeEstimates: () => {
        if (rate === null) {
          throw new ConnectError('no estimator', Code.Unavailable);
        }
        return { estimates: [{ targetBlocks: 1, satPerVbyte: rate }] };
      },
    });
  });
  return render(
    <RpcProvider transport={transport} bitwindowdTransport={transport}>
      <PublicMove />
    </RpcProvider>,
  );
}

afterEach(() => {
  cleanup();
  nav.push.mockClear();
});

describe('public move limits', () => {
  it('keeps the fees out of the most that a move takes', () => {
    expect(depositTxVBytes).toBe(374);
    expect(maxDepositSats(1000n, 300n)).toBe(700n);
    expect(maxDepositSats(100n, 300n)).toBe(0n);
    expect(maxDepositSats(undefined, 300n)).toBeNull();
    expect(maxWithdrawSats(20_000n, 1000n, 10_000n)).toBe(9000n);
    expect(maxWithdrawSats(20_000n, 1000n, null)).toBeNull();
  });
});

describe('public move', () => {
  it('deposits to the Thunder address of the wallet with the estimated fee', async () => {
    const wallet = fakeWallet();
    show(2);
    expect(await screen.findByText('0.0000,0748 ECX')).toBeTruthy();
    expect(screen.getByText('Lk2pGB…3UhBzp')).toBeTruthy();
    expect(screen.getByText('Thunder adds the coins after about 2 blocks.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('0.0010,0000 ECX is on the way to Thunder')).toBeTruthy();
    expect(wallet.depositToSidechain).toHaveBeenCalledWith(9, thunderAddress, 100_000n, 748n);
    expect(screen.getByText('After about 2 blocks')).toBeTruthy();
    expect(fake.refresh).toHaveBeenCalled();
  });

  it('fills the most that a deposit takes, and stops a larger amount', async () => {
    fakeWallet();
    show(2);
    await screen.findByText('0.0000,0748 ECX');
    fireEvent.click(screen.getByRole('button', { name: 'Max' }));
    expect(screen.getByRole('button', { name: '0.0099,9252 ECX' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '0.0099,9252 ECX' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.02' } });
    expect(screen.getByText('You can move 0.0099,9252 ECX at most.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Move' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('pays the minimum rate when the node has no estimate', async () => {
    fakeWallet();
    show(null);
    expect(await screen.findByText('No fee estimate yet. Paying the 1 szat/vB minimum.')).toBeTruthy();
    expect(screen.getByText('0.0000,0374 ECX')).toBeTruthy();
  });

  it('turns into a slow withdrawal to the L1 address of the wallet', async () => {
    const wallet = fakeWallet();
    show(2);
    await screen.findByText('0.0000,0748 ECX');
    fireEvent.click(screen.getByRole('button', { name: 'Change Direction' }));
    expect(screen.getByText('You cannot cancel a slow withdrawal.')).toBeTruthy();
    expect(screen.getByText('Not for Thunder')).toBeTruthy();
    expect(screen.getByText('In 60 to 100 minutes')).toBeTruthy();
    expect(screen.getByText('Fee 0.0001,1000 ECX')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() =>
      expect(wallet.withdrawFromSidechain).toHaveBeenCalledWith('thunder', l1Address, 100_000n, 1000n, 10_000n),
    );
    expect(await screen.findByText('0.0010,0000 ECX is on the way to eCash')).toBeTruthy();
  });
});
