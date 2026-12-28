'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { type BrowserState, browserSession } from '@/lib/browser-session';
import { publicMode } from '@/lib/mode';
import { useWalletStatus } from '@/lib/queries';
import { useBitwindowdTransport, useDrivechaindTransport } from '@/lib/rpc';
import { type ChainId, NodeWallet, type Wallet } from '@/lib/wallet';

const serverState: BrowserState = { kind: 'loading' };
const noState: BrowserState = { kind: 'none' };
const noSubscribe = () => () => {};

/** The state of the browser wallet of public mode. Node mode has none. */
export function useBrowserState(): BrowserState {
  const session = publicMode ? browserSession() : null;
  return useSyncExternalStore(
    session?.subscribe ?? noSubscribe,
    session?.state ?? (() => noState),
    () => serverState,
  );
}

export const walletKeys = {
  all: ['wallet'] as const,
  node: (state: number, id: string) => ['wallet', 'node', state, id] as const,
  balance: (kind: string, chain: ChainId) => ['wallet', kind, 'balance', chain] as const,
  transactions: (kind: string, chain: ChainId) => ['wallet', kind, 'transactions', chain] as const,
  address: (kind: string, chain: ChainId) => ['wallet', kind, 'address', chain] as const,
};

function useNodeWallet(): Wallet | null {
  const drivechaind = useDrivechaindTransport();
  const bitwindowd = useBitwindowdTransport();
  const status = useWalletStatus();
  const state = status.data?.state ?? 0;
  const id = status.data?.activeWalletId ?? '';
  const wallet = useQuery({
    queryKey: walletKeys.node(state, id),
    queryFn: () => NodeWallet.connect({ drivechaind, bitwindowd }),
    enabled: status.data !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return wallet.data ?? null;
}

function useBrowserWallet(): Wallet | null {
  const state = useBrowserState();
  return state.kind === 'unlocked' ? state.wallet : null;
}

/** The wallet that the pages use: the browser wallet in public mode, the node wallet else. Null while locked. */
export const useWallet: () => Wallet | null = publicMode ? useBrowserWallet : useNodeWallet;

const refetchMs = 30_000;

export function useWalletBalance(chain: ChainId) {
  const wallet = useWallet();
  return useQuery({
    queryKey: walletKeys.balance(wallet?.kind ?? 'none', chain),
    queryFn: () => (wallet as Wallet).balance(chain),
    enabled: wallet !== null,
    refetchInterval: refetchMs,
  });
}

export function useWalletTransactions(chain: ChainId) {
  const wallet = useWallet();
  return useQuery({
    queryKey: walletKeys.transactions(wallet?.kind ?? 'none', chain),
    queryFn: () => (wallet as Wallet).transactions(chain),
    enabled: wallet !== null,
    refetchInterval: refetchMs,
  });
}

/** An unused receive address of chain. new() gives the next one. */
export function useReceiveAddress(chain: ChainId) {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const key = walletKeys.address(wallet?.kind ?? 'none', chain);
  const address = useQuery({
    queryKey: key,
    queryFn: () => (wallet as Wallet).receiveAddress(chain),
    enabled: wallet !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const next = useCallback(() => queryClient.invalidateQueries({ queryKey: key }), [queryClient, key]);
  return { ...address, next };
}

/** Reads the balances and the transactions again, after a send. */
export function useRefreshWallet(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await queryClient.invalidateQueries({
      predicate: (q) => q.queryKey[0] === 'wallet' && (q.queryKey[2] === 'balance' || q.queryKey[2] === 'transactions'),
    });
  }, [queryClient]);
}
