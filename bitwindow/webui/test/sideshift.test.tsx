import { createClient, createRouterTransport } from '@connectrpc/connect';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BuyPanel, SellPanel } from '@/components/sideshift';
import { OrchestratorService } from '@/gen/orchestrator/v1/orchestrator_pb';
import { type CreateShiftRequest, type GetPairRequest, SideShiftService } from '@/gen/web/v1/sideshift_pb';
import { type PreviewSendRequest, type SendTransactionRequest, WalletManagerService, WalletState } from '@/gen/walletmanager/v1/walletmanager_pb';
import { RpcProvider } from '@/lib/rpc';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const sideshift = vi.hoisted(() => ({ client: undefined as unknown }));

vi.mock('@/lib/rpc', async (original) => ({
  ...(await original<typeof import('@/lib/rpc')>()),
  usePublicSession: () => ({ sideshift: sideshift.client }),
}));

afterEach(() => {
  cleanup();
});

const walletAddress = 'ecash1qwalletaddressofthebrowser';
const depositAddress = 'TDepositAddressOfTheShift1234';
const payoutAddress = 'TPayoutAddressOfTheUser5678';

const assets = [
  { coin: 'USDT', network: 'tron', name: 'Tether' },
  { coin: 'BTC', network: 'bitcoin', name: 'Bitcoin' },
  { coin: 'USDT', network: 'ton', name: 'Tether', memo: true },
  { coin: 'ECX', network: 'ecx', name: 'eCash (ECX)' },
];

function setup({
  permissions = { configured: true, createShift: true },
  statuses = ['waiting'],
}: { permissions?: { configured: boolean; createShift: boolean }; statuses?: string[] } = {}) {
  const pairs: GetPairRequest[] = [];
  const shifts: CreateShiftRequest[] = [];
  const previews: PreviewSendRequest[] = [];
  const sends: SendTransactionRequest[] = [];
  let reads = 0;
  sideshift.client = createClient(
    SideShiftService,
    createRouterTransport(({ service }) => {
      service(SideShiftService, {
        getPermissions: () => permissions,
        listCoins: () => ({ assets }),
        getPair: (req) => {
          pairs.push(req);
          return req.settle?.coin === 'ECX'
            ? { rate: '0.0671214078', min: '24.36', max: '23008.835185' }
            : { rate: '14.0025042', min: '1.67367238', max: '68.70576268' };
        },
        createShift: (req) => {
          shifts.push(req);
          return {
            shift: { id: 'shift1', status: 'waiting', deposit: req.deposit, settle: req.settle, depositAddress, depositMin: '24.36', depositMax: '23008.835185' },
          };
        },
        getShift: (req) => {
          const status = statuses[Math.min(reads, statuses.length - 1)];
          reads++;
          return { shift: { id: req.id, status, depositAddress, depositMin: '24.36', depositMax: '23008.835185' } };
        },
      });
    }),
  );
  const transport = createRouterTransport(({ service }) => {
    service(OrchestratorService, { getDatadirNetwork: () => ({ selectedId: 'ecash', selectedName: 'eCash' }) });
    service(WalletManagerService, {
      getWalletStatus: () => ({ state: WalletState.UNLOCKED, activeWalletId: 'w1' }),
      getBalance: () => ({ confirmedSats: 2_000_000_000 }),
      getNewAddress: () => ({ address: walletAddress }),
      estimateFee: () => ({ satPerVbyte: 2 }),
      previewSend: (req) => {
        previews.push(req);
        return { feeSats: 300n };
      },
      sendTransaction: (req) => {
        sends.push(req);
        return { txid: 'f'.repeat(64) };
      },
    });
  });
  return { transport, pairs, shifts, previews, sends };
}

function show(panel: ReactNode, transport: ReturnType<typeof setup>['transport']) {
  render(<RpcProvider transport={transport}>{panel}</RpcProvider>);
}

/** The step row of a title: a done step has no number, a later step is dim. */
function step(title: string) {
  const row = screen.getByText(title).parentElement?.parentElement as HTMLElement;
  return { done: !/^\d/.test(row.textContent ?? ''), dim: row.className.includes('opacity-50') };
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('BuyPanel', () => {
  it('shows the coin picker, the rate, the limits and SideShift.ai', async () => {
    const { transport } = setup();
    show(<BuyPanel onClose={() => {}} />, transport);
    expect(await screen.findByText('1 USDT ≈ 0.0671214 ECX')).toBeTruthy();
    expect(screen.getByText('Buy ECX')).toBeTruthy();
    expect(screen.getByText('Limits: 24.36–23008.835185 USDT')).toBeTruthy();
    expect(screen.getByText('Powered by SideShift.ai')).toBeTruthy();
    expect(button('Pay with').textContent).toContain('USDT · Tron');
  });

  it('makes a shift to a wallet address and shows the deposit address with the steps', async () => {
    const { transport, shifts } = setup();
    show(<BuyPanel onClose={() => {}} />, transport);
    await screen.findByText('1 USDT ≈ 0.0671214 ECX');
    fireEvent.click(button('Continue'));
    expect(await screen.findByText('Deposit address')).toBeTruthy();
    expect(shifts[0].settleAddress).toBe(walletAddress);
    expect(shifts[0].deposit).toMatchObject({ coin: 'USDT', network: 'tron' });
    expect(screen.getByText('Send USDT · Tron to this address from another wallet, and your ECX will arrive here.')).toBeTruthy();
    expect(step('Waiting for your deposit')).toEqual({ done: false, dim: false });
    expect(step('USDT payment received')).toEqual({ done: false, dim: true });
    expect(button('Copy Address')).toBeTruthy();
  });

  it('moves the steps when SideShift.ai sends the ECX', async () => {
    const { transport } = setup({ statuses: ['settling'] });
    show(<BuyPanel onClose={() => {}} />, transport);
    await screen.findByText('1 USDT ≈ 0.0671214 ECX');
    fireEvent.click(button('Continue'));
    await waitFor(() => expect(step('Waiting for your deposit').done).toBe(true));
    expect(step('USDT payment received')).toEqual({ done: true, dim: false });
    expect(step('Sending ECX to your wallet')).toEqual({ done: false, dim: false });
  });

  it('shows only the title and the blocked line where SideShift.ai makes no shifts', async () => {
    const { transport } = setup({ permissions: { configured: true, createShift: false } });
    show(<BuyPanel onClose={() => {}} />, transport);
    expect(await screen.findByText('SideShift.ai is not available in your country.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });
});

describe('SellPanel', () => {
  it('makes the shift, confirms the send to its deposit address and shows the sale steps', async () => {
    const { transport, shifts, previews, sends } = setup({ statuses: ['processing'] });
    show(<SellPanel onClose={() => {}} />, transport);
    expect(await screen.findByText('You get ≈ 0 USDT')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '10' } });
    fireEvent.change(screen.getByPlaceholderText('USDT address'), { target: { value: payoutAddress } });
    expect(await screen.findByText('You get ≈ 140.025042 USDT')).toBeTruthy();
    fireEvent.click(button('Review'));
    expect(await screen.findByRole('button', { name: 'Confirm Sale' })).toBeTruthy();
    expect(shifts[0]).toMatchObject({ settleAddress: payoutAddress, refundAddress: walletAddress });
    expect(previews[0].destinations).toEqual({ [depositAddress]: 1_000_000_000n });
    expect(sends).toHaveLength(0);
    await act(async () => fireEvent.click(button('Confirm Sale')));
    expect(await screen.findByText('ECX sent, waiting for confirmation')).toBeTruthy();
    expect(sends[0].destinations).toEqual({ [depositAddress]: 1_000_000_000n });
    await waitFor(() => expect(step('ECX sent, waiting for confirmation').done).toBe(true));
    expect(step('Payout sent')).toEqual({ done: false, dim: true });
  });

  it('shows the limits when the amount is outside them', async () => {
    const { transport } = setup();
    show(<SellPanel onClose={() => {}} />, transport);
    await screen.findByText('You get ≈ 0 USDT');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '100' } });
    expect(await screen.findByText('Limits: 1.67367238–68.70576268 ECX')).toBeTruthy();
  });
});
