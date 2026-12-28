import { createRouterTransport } from '@connectrpc/connect';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicSend } from '@/components/public-send';
import { AddressService } from '@/gen/orchestrator/v1/address_pb';
import {
  balanceAfterSats,
  feeChoiceLabel,
  feeRateLabel,
  feeTargetLabel,
  formatAmount,
  parseAmount,
  withdrawalDuration,
} from '@/lib/public-send';
import { RpcProvider } from '@/lib/rpc';
import { ecash } from '@/lib/ticker';
import type { Wallet } from '@/lib/wallet';

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
const fake = vi.hoisted(() => ({ wallet: null as unknown, refresh: vi.fn(async () => {}) }));

vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/send',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/mode', async (actual) => {
  const mode = await actual<typeof import('@/lib/mode')>();
  return { ...mode, appMode: 'public', publicMode: true, walletNetworkName: 'signet' };
});

vi.mock('@/lib/wallet-hooks', () => ({
  useWallet: () => fake.wallet,
  useWalletBalance: () => ({ data: { confirmedSats: 1_000_000n, pendingSats: 0n } }),
  useRefreshWallet: () => fake.refresh,
}));

const address = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx';
const txid = 'ab'.repeat(32);

function fakeWallet() {
  const wallet = {
    kind: 'browser',
    previewSend: vi.fn(async (_chain: string, _to: string, amount: bigint) => ({
      feeSats: 300n,
      totalSats: amount + 300n,
      changeSats: 0n,
    })),
    send: vi.fn(async () => txid),
  };
  fake.wallet = wallet as unknown as Wallet;
  return wallet;
}

const transport = createRouterTransport(({ service }) => {
  service(AddressService, {
    getFeeEstimates: () => ({
      estimates: [
        { targetBlocks: 1, satPerVbyte: 2 },
        { targetBlocks: 3, satPerVbyte: 1.5 },
        { targetBlocks: 6, satPerVbyte: 1 },
      ],
    }),
  });
});

function show() {
  return render(
    <RpcProvider transport={transport} bitwindowdTransport={transport}>
      <PublicSend />
    </RpcProvider>,
  );
}

afterEach(() => {
  cleanup();
  nav.push.mockClear();
});

describe('public send texts', () => {
  it('names fee targets and rates as the Send panel does', () => {
    expect(feeTargetLabel(1)).toBe('Next Block');
    expect(feeTargetLabel(6)).toBe('6 Blocks');
    expect(feeRateLabel(2, ecash)).toBe('2 szat/vB');
    expect(feeRateLabel(1.5, ecash)).toBe('1.5 szat/vB');
    expect(feeChoiceLabel(3, 1.5, ecash)).toBe('3 Blocks · 1.5 szat/vB');
    expect(feeChoiceLabel(1, undefined, ecash)).toBe('Next Block');
  });

  it('reads and shows amounts in both units', () => {
    expect(parseAmount('0.001', 'coin')).toBe(100_000n);
    expect(parseAmount('100 000', 'sub')).toBe(100_000n);
    expect(parseAmount('0.5', 'sub')).toBeNull();
    expect(formatAmount(100_000n, 'sub', ecash)).toBe('100 000 szats');
    expect(balanceAfterSats(1000n, 300n)).toBe(700n);
    expect(balanceAfterSats(undefined, 300n)).toBeNull();
  });

  it('gives the time of a slow withdrawal', () => {
    expect(withdrawalDuration(5)).toBe('60 to 100 minutes');
    expect(withdrawalDuration(6048)).toBe('6 to 12 weeks');
  });
});

describe('public send', () => {
  it('previews the fee, sends and shows the TXID', async () => {
    const wallet = fakeWallet();
    show();
    fireEvent.focus(screen.getByLabelText('Amount'));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toBe('0.001');
    fireEvent.blur(screen.getByLabelText('Amount'));
    expect(screen.getByRole('button', { name: '0.0010,0000 ECX' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: address } });
    expect(await screen.findByText('0.0000,0300 ECX')).toBeTruthy();
    expect(screen.getByText('0.0089,9700 ECX')).toBeTruthy();
    expect(wallet.previewSend).toHaveBeenLastCalledWith('l1', address, 100_000n, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sent 0.0010,0000 ECX to')).toBeTruthy();
    expect(wallet.send).toHaveBeenCalledWith('l1', address, 100_000n, 2);
    expect(screen.getByText('abab…abab')).toBeTruthy();
    expect(fake.refresh).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(nav.push).toHaveBeenCalledWith('/');
  });

  it('uses the rate of the fee target that the Fee panel selects', async () => {
    const wallet = fakeWallet();
    show();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: address } });
    await screen.findByText('0.0000,0300 ECX');
    fireEvent.click(screen.getByRole('button', { name: /^Fee/ }));
    expect(await screen.findByText('2 szat/vB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /3 Blocks/ }));
    expect(await screen.findByText('1.5 szat/vB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(wallet.previewSend).toHaveBeenLastCalledWith('l1', address, 100_000n, 1.5));
  });

  it('shows why the wallet cannot send', async () => {
    const wallet = fakeWallet();
    wallet.previewSend.mockRejectedValue(new Error('the wallet holds 10 sats, the send needs 100300 sats'));
    show();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: address } });
    expect(await screen.findByText('The wallet holds 10 sats, the send needs 100300 sats')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('clears the form from the menu', async () => {
    fakeWallet();
    show();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.001' } });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Clear All' }));
    expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toBe('');
  });
});
