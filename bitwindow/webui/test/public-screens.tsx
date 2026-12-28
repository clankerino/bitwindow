import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { createRouterTransport } from '@connectrpc/connect';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { BitwindowdService } from '@/gen/bitwindowd/v1/bitwindowd_pb';
import { RpcProvider } from '@/lib/rpc';
import type { WalletTx } from '@/lib/wallet';

export type Query<T> = { data?: T; error: Error | null; isPending: boolean; fetchStatus: 'idle' | 'fetching' };

export const ready = <T,>(data: T): Query<T> => ({ data, error: null, isPending: false, fetchStatus: 'idle' });
export const failed = <T,>(message: string): Query<T> => ({
  error: new Error(message),
  isPending: false,
  fetchStatus: 'idle',
});

export type WalletState = {
  balance: Query<{ confirmedSats: bigint; pendingSats: bigint }>;
  transactions: Query<WalletTx[]>;
  address: Query<string>;
  next: () => Promise<void>;
};

export function walletState(): WalletState {
  return {
    balance: ready({ confirmedSats: 150_000_000n, pendingSats: 2_500_000n }),
    transactions: ready([]),
    address: ready('tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'),
    next: vi.fn(async () => {}),
  };
}

export function wideScreen(wide: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: wide && query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

const transport = createRouterTransport(({ service }) => {
  service(BitwindowdService, {
    getPrice: () => ({ usd: 18.21, symbol: 'ECX', updatedAt: timestampFromMs(Date.now() - 5_000), error: '' }),
  });
});

export function clipboard() {
  const writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

export function show(page: ReactNode) {
  return render(
    <RpcProvider transport={transport} bitwindowdTransport={transport}>
      {page}
    </RpcProvider>,
  );
}
