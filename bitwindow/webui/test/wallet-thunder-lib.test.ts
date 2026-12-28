// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { mnemonicToSeed } from '@scure/bip39';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { formatAddress, loadThunderWasm } from '@/lib/thunder-wasm';
import { BrowserWallet } from '@/lib/wallet/browser-wallet';
import { Bip84Account } from '@/lib/wallet/keys';
import { walletNetwork } from '@/lib/wallet/network';
import { ThunderAccount } from '@/lib/wallet/thunder';
import { InsufficientFunds, WalletLocked } from '@/lib/wallet/types';
import { FakeChain, testMnemonic } from './wallet-chain';

const index1 = '3HUkLrWpbvLCHwCtUmVhewwRxzBv';
const index2 = '2oc4iJyBmMLn9max1ceg3Qdjdm1g';
const index3 = 'twB9xKaE8dQqNKbTMNaEWsBxonR';
const l1Address = 'tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl';

beforeAll(async () => {
  await loadThunderWasm(await readFile(new URL('../src/gen/thunder-wasm/thunder_wasm_bg.wasm', import.meta.url)));
});

async function setup() {
  const seed = await mnemonicToSeed(testMnemonic);
  const chain = new FakeChain();
  const thunder = new ThunderAccount(Uint8Array.from(seed));
  const wallet = new BrowserWallet(Bip84Account.fromSeed(seed, walletNetwork('signet')), thunder, {
    source: chain,
    activeSlots: async () => [9],
  });
  const signed: string[] = [];
  for (const method of ['transfer', 'withdraw'] as const) {
    const real = thunder[method].bind(thunder) as (...args: unknown[]) => { txid: string };
    vi.spyOn(thunder, method).mockImplementation(((...args: unknown[]) => {
      const out = real(...args);
      signed.push(out.txid);
      return out;
    }) as never);
  }
  chain.thunderTxid = () => signed[signed.length - 1];
  return { chain, wallet, thunder };
}

describe('ThunderAccount', () => {
  it('derives the node wallet addresses from index 1', async () => {
    const thunder = new ThunderAccount(Uint8Array.from(await mnemonicToSeed(testMnemonic)));
    expect([1, 2, 3].map((i) => thunder.address(i))).toEqual([index1, index2, index3]);
    expect(thunder.indexOf(index2)).toBe(2);
  });
});

describe('BrowserWallet on Thunder', () => {
  it('scans from index 1 with a gap of 20 and gives balance, history and the receive address', async () => {
    const { chain, wallet } = await setup();
    expect(await wallet.receiveAddress('thunder')).toBe(index1);
    expect(chain.thunderCalls[0]).toHaveLength(20);
    expect(chain.thunderCalls[0][0]).toBe(index1);
    chain.fundThunder(index1, 30_000n);
    chain.fundThunder(index2, 20_000n);
    expect(await wallet.balance('thunder')).toEqual({ confirmedSats: 50_000n, pendingSats: 0n });
    expect((await wallet.transactions('thunder')).map((t) => [t.chain, t.amountSats])).toEqual([
      ['thunder', 30_000n],
      ['thunder', 20_000n],
    ]);
    expect(await wallet.receiveAddress('thunder')).toBe(index3);
  });

  it('signs a transfer with change and submits the transaction JSON', async () => {
    const { chain, wallet } = await setup();
    chain.fundThunder(index1, 30_000n);
    expect(await wallet.previewSend('thunder', index3, 10_000n)).toEqual({
      feeSats: 1000n,
      totalSats: 11_000n,
      changeSats: 19_000n,
    });
    const txid = await wallet.send('thunder', index3, 10_000n);
    expect(txid).toMatch(/^[0-9a-f]{64}$/);
    const tx = JSON.parse(chain.thunderSubmits[0]);
    expect(JSON.stringify(tx)).toContain(index3);
    expect(JSON.stringify(tx)).toContain(index2);
  });

  it('signs a withdrawal to an L1 address', async () => {
    const { chain, wallet } = await setup();
    chain.fundThunder(index1, 100_000n);
    const txid = await wallet.withdrawFromSidechain('thunder', l1Address, 50_000n, 1000n, 10_000n);
    expect(txid).toMatch(/^[0-9a-f]{64}$/);
    expect(chain.thunderSubmits[0]).toContain('Withdrawal');
    await expect(wallet.withdrawFromSidechain('thunder', 'not-an-address', 1n, 1n, 1n)).rejects.toThrow();
  });

  it('refuses a send the coins cannot pay, a node that gives another txid, and calls after lock', async () => {
    const { chain, wallet } = await setup();
    chain.fundThunder(index1, 5_000n);
    await expect(wallet.send('thunder', index3, 4_500n)).rejects.toBeInstanceOf(InsufficientFunds);
    chain.thunderTxid = () => '00'.repeat(32);
    await expect(wallet.send('thunder', index3, 1_000n)).rejects.toThrow('the wallet signed');
    wallet.lock();
    await expect(wallet.balance('thunder')).rejects.toBeInstanceOf(WalletLocked);
  });

  it('takes a deposit address of the Thunder slot as the recipient', async () => {
    const { chain, wallet } = await setup();
    chain.fundThunder(index1, 30_000n);
    await wallet.send('thunder', formatAddress(index3), 1_000n);
    expect(chain.thunderSubmits[0]).toContain(index3);
  });
});
