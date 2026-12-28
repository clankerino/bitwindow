import { describe, expect, it } from 'vitest';
import {
  csvText,
  entriesCsvRows,
  filterEntries,
  groupEntries,
  paidSats,
  sortEntries,
  transactionSteps,
  walletEntries,
} from '@/lib/public-activity';
import type { WalletTx } from '@/lib/wallet';

const now = new Date(2026, 11, 28, 12, 0);
const at = (d: number, h = 10) => Math.floor(new Date(2026, 11, d, h).getTime() / 1000);

const txs: WalletTx[] = [
  { txid: 'aa01', chain: 'l1', amountSats: 50_000n, blockHeight: 100, time: at(28) },
  { txid: 'bb02', chain: 'l1', amountSats: -21_000n, feeSats: 1_000n, blockHeight: 90, time: at(27) },
  { txid: 'cc03', chain: 'l1', amountSats: 7_000n, time: at(28, 11) },
  { txid: 'dd04', chain: 'l1', amountSats: 3_000n, blockHeight: 10, time: at(2) },
];

describe('public activity', () => {
  it('reads wallet transactions as rows', () => {
    const [received, sent, pending] = walletEntries(txs);
    expect(received).toMatchObject({ title: 'Received', type: 'received', state: null, pending: false });
    expect(sent).toMatchObject({ title: 'Sent', type: 'sent', sats: -21_000n });
    expect(pending).toMatchObject({ pending: true, state: '0 confirmations' });
  });

  it('puts pending rows first, then days and months', () => {
    const groups = groupEntries(walletEntries(txs), now);
    expect(groups.map(([heading, rows]) => [heading, rows.map((r) => r.tx.txid)])).toEqual([
      ['Pending', ['cc03']],
      ['Today', ['aa01']],
      ['Yesterday', ['bb02']],
      ['December', ['dd04']],
    ]);
  });

  it('gives rows with no time their own group', () => {
    const groups = groupEntries(walletEntries([{ txid: 'ee05', chain: 'l1', amountSats: 1n, blockHeight: 1 }]), now);
    expect(groups.map(([heading]) => heading)).toEqual(['No Date']);
  });

  it('filters by type, range, txid and signed amount', () => {
    const entries = walletEntries(txs);
    const ids = (q: string, type: 'sent' | 'received' | null = null, range = null as null | { start: Date; end: Date }) =>
      filterEntries(entries, { query: q, type, range }).map((e) => e.tx.txid);
    expect(ids('', 'sent')).toEqual(['bb02']);
    expect(ids('dd0')).toEqual(['dd04']);
    expect(ids('-20000')).toEqual(['bb02']);
    expect(ids('+21000')).toEqual([]);
    expect(ids('', null, { start: new Date(2026, 11, 27), end: new Date(2026, 11, 27) })).toEqual(['bb02']);
  });

  it('sorts by amount and by date', () => {
    const entries = walletEntries(txs);
    expect(sortEntries(entries, 'amount', true).map((e) => e.tx.txid)).toEqual(['dd04', 'cc03', 'bb02', 'aa01']);
    expect(sortEntries(entries, 'date', false).map((e) => e.tx.txid)).toEqual(['cc03', 'aa01', 'bb02', 'dd04']);
  });

  it('writes CSV with quotes where necessary', () => {
    const rows = entriesCsvRows(walletEntries([txs[1]]));
    expect(rows[0][0]).toBe('Date');
    expect(rows[1]).toEqual(['2026-12-27 10:00:00', 'Sent', 'Confirmed', 'bb02', '', '-21000', '1000', '', '']);
    expect(csvText([['a,b', 'say "x"']])).toBe('"a,b","say ""x"""');
  });

  it('shows what a transaction paid, without its fee', () => {
    expect(paidSats(-21_000n, 1_000n)).toBe(20_000n);
    expect(paidSats(-500n, 1_000n)).toBe(500n);
    expect(paidSats(5n, 0n)).toBe(5n);
  });

  it('counts confirmations from the tip', () => {
    expect(transactionSteps(txs[0], now, 102)[1]).toEqual({ title: 'Confirmed', detail: '3 confirmations', state: 'done' });
    expect(transactionSteps(txs[0], now, null)[1].detail).toBe('');
    expect(transactionSteps(txs[2], now, 102)).toEqual([
      { title: 'Seen by Your Node', detail: '28 December 11:00', state: 'done' },
      { title: 'Confirmed', detail: 'Waits for the next block', state: 'current' },
    ]);
  });
});
