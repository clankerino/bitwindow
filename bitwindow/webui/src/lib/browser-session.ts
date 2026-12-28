import { createClient, type Transport } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { OrchestratorService } from '@/gen/orchestrator/v1/orchestrator_pb';
import { gatewayUrl, type WalletNetworkName, walletNetworkName } from '@/lib/mode';
import {
  activeSlots,
  addressSource,
  type BrowserWalletStore,
  createBrowserWalletStore,
  type Wallet,
  type WalletNetwork,
  walletNetwork,
} from '@/lib/wallet';

/** The state of the wallet of this browser. */
export type BrowserState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'none' }
  | { kind: 'locked' }
  | { kind: 'unlocked'; wallet: Wallet };

/** The wallet of this browser, with its state as an external store for React. */
export type BrowserSession = {
  state(): BrowserState;
  subscribe(listener: () => void): () => void;
  /** Reads again if a wallet exists. */
  load(): Promise<void>;
  /** Seals a new wallet and gives its words. The wallet stays locked. */
  create(password: string): Promise<string>;
  restore(mnemonic: string, password: string): Promise<void>;
  unlock(password: string): Promise<void>;
  lock(): void;
  exportMnemonic(password: string): Promise<string>;
  wipe(): Promise<void>;
};

/** Opens the wallet store when opened resolves. load() shows a failure of opened as the error state. */
export function createBrowserSession(opened: Promise<BrowserWalletStore>): BrowserSession {
  let store: BrowserWalletStore | null = null;
  const ready = opened.then((s) => {
    store = s;
    return s;
  });
  let state: BrowserState = { kind: 'loading' };
  const listeners = new Set<() => void>();
  const set = (next: BrowserState) => {
    state = next;
    for (const l of listeners) {
      l();
    }
  };
  const load = async () => {
    try {
      set((await (await ready).exists()) ? { kind: 'locked' } : { kind: 'none' });
    } catch (err) {
      set({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };
  return {
    state: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    create: async (password) => {
      const { mnemonic } = await (await ready).create(password);
      set({ kind: 'locked' });
      return mnemonic;
    },
    restore: async (mnemonic, password) => {
      const s = await ready;
      await s.restore(mnemonic, password);
      set({ kind: 'unlocked', wallet: await s.unlock(password) });
    },
    unlock: async (password) => {
      set({ kind: 'unlocked', wallet: await (await ready).unlock(password) });
    },
    lock: () => {
      store?.lock();
      set({ kind: 'locked' });
    },
    exportMnemonic: async (password) => (await ready).exportMnemonic(password),
    wipe: async () => {
      await (await ready).wipe();
      set({ kind: 'none' });
    },
  };
}

let transport: Transport | null = null;

/** The one transport of public mode: the gateway, with no credentials. */
export function gatewayTransport(): Transport {
  transport ??= createConnectTransport({
    baseUrl: gatewayUrl,
    useBinaryFormat: true,
    fetch: (input, init) => fetch(input, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer' }),
  });
  return transport;
}

/** The rules of the wallet network. eCash reads its replay locktime from the node catalog. */
export async function browserNetwork(name: WalletNetworkName, transport: Transport): Promise<WalletNetwork> {
  if (name !== 'ecash') {
    return walletNetwork(name);
  }
  const { replayLockTime } = await createClient(OrchestratorService, transport).getForkStatus({});
  if (!replayLockTime) {
    throw new Error('The node has not loaded the network catalog yet. Reload the page later.');
  }
  return walletNetwork('ecash', { replayLockTime });
}

let session: BrowserSession | null = null;

/** The browser wallet of public mode. */
export function browserSession(): BrowserSession {
  if (!session) {
    const gateway = gatewayTransport();
    session = createBrowserSession(
      browserNetwork(walletNetworkName, gateway).then((network) =>
        createBrowserWalletStore({ network, source: addressSource(gateway), activeSlots: activeSlots(gateway) }),
      ),
    );
    void session.load();
  }
  return session;
}
