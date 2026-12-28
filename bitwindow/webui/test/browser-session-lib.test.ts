import { createRouterTransport } from '@connectrpc/connect';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { OrchestratorService } from '@/gen/orchestrator/v1/orchestrator_pb';
import { browserNetwork, createBrowserSession } from '@/lib/browser-session';
import { createBrowserWalletStore, walletNetwork, WrongPassword } from '@/lib/wallet';
import { FakeChain, testMnemonic } from './wallet-chain';

function newSession() {
  return createBrowserSession(
    Promise.resolve(
      createBrowserWalletStore({
        network: walletNetwork('signet'),
        source: new FakeChain(),
        activeSlots: async () => [],
        idb: new IDBFactory(),
        iterations: 1000,
      }),
    ),
  );
}

describe('browser session', () => {
  it('goes from no wallet to locked, unlocked, locked and wiped', async () => {
    const session = newSession();
    const seen: string[] = [];
    session.subscribe(() => seen.push(session.state().kind));
    expect(session.state().kind).toBe('loading');
    await session.load();
    expect(session.state().kind).toBe('none');
    const mnemonic = await session.create('password1');
    expect(mnemonic.split(' ')).toHaveLength(12);
    expect(session.state().kind).toBe('locked');
    await expect(session.unlock('wrong')).rejects.toBeInstanceOf(WrongPassword);
    await session.unlock('password1');
    const state = session.state();
    expect(state.kind === 'unlocked' && state.wallet.isUnlocked()).toBe(true);
    expect(await session.exportMnemonic('password1')).toBe(mnemonic);
    session.lock();
    expect(state.kind === 'unlocked' && state.wallet.isUnlocked()).toBe(false);
    await session.wipe();
    expect(seen).toEqual(['none', 'locked', 'unlocked', 'locked', 'none']);
  });

  it('restores a phrase and unlocks it', async () => {
    const session = newSession();
    await session.load();
    await session.restore(testMnemonic.toUpperCase(), 'password1');
    expect(session.state().kind).toBe('unlocked');
    expect(await session.exportMnemonic('password1')).toBe(testMnemonic);
  });

  it('shows a store that does not open as the error state', async () => {
    const session = createBrowserSession(Promise.reject(new Error('catalog not loaded')));
    await session.load();
    expect(session.state()).toEqual({ kind: 'error', message: 'catalog not loaded' });
  });
});

describe('browser network', () => {
  const forkStatus = (replayLockTime: number) =>
    createRouterTransport(({ service }) => {
      service(OrchestratorService, { getForkStatus: () => ({ replayLockTime }) });
    });

  it('reads the eCash replay locktime from the node', async () => {
    const network = await browserNetwork('ecash', forkStatus(499999998));
    expect(network.replayLockTime).toBe(499999998);
    expect(network.opDrivechain).toBe(0xb7);
  });

  it('refuses an eCash network before the node has the catalog', async () => {
    await expect(browserNetwork('ecash', forkStatus(0))).rejects.toThrow('network catalog');
  });

  it('makes no node call for another network', async () => {
    const none = createRouterTransport(() => {});
    expect((await browserNetwork('signet', none)).replayLockTime).toBeNull();
  });
});
