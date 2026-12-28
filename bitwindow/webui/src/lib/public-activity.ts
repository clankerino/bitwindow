import { activityGroup } from '@/lib/activity';
import { confirmationsText, formatClock, formatCoin } from '@/lib/format';
import type { WalletTx } from '@/lib/wallet';

export type EntryType = 'sent' | 'received' | 'deposit' | 'withdrawal';

/** The filters of the Activity page, in menu order, with their names. */
export const entryTypes: { type: EntryType; label: string }[] = [
  { type: 'sent', label: 'Sent' },
  { type: 'received', label: 'Received' },
  { type: 'deposit', label: 'Deposits' },
  { type: 'withdrawal', label: 'Withdrawals' },
];

/** One row of an Activity list. */
export type ActivityEntry = {
  id: string;
  type: EntryType;
  title: string;
  /** The state of a pending row. Null shows the time. */
  state: string | null;
  /** The change of the balance, in sats. */
  sats: bigint;
  time: Date | null;
  pending: boolean;
  tx: WalletTx;
};

export const noTimeGroup = 'No Date';

/** The rows of the transactions of a wallet. */
export function walletEntries(transactions: WalletTx[]): ActivityEntry[] {
  return transactions.map((tx) => {
    const confirmed = tx.blockHeight !== undefined;
    return {
      id: `tx:${tx.txid}`,
      type: tx.amountSats > 0n ? 'received' : 'sent',
      title: tx.amountSats > 0n ? 'Received' : 'Sent',
      state: confirmed ? null : confirmationsText(0),
      sats: tx.amountSats,
      time: tx.time ? new Date(tx.time * 1000) : null,
      pending: !confirmed,
      tx,
    };
  });
}

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "22 December", with the year when it is not the year of now. */
function dayText(time: Date, now: Date): string {
  const day = `${time.getDate()} ${monthNames[time.getMonth()]}`;
  return time.getFullYear() === now.getFullYear() ? day : `${day} ${time.getFullYear()}`;
}

/** The time of a row: the clock of today and yesterday, else the day. */
export function activityTime(time: Date, now: Date): string {
  const group = activityGroup(time, now);
  return group === 'Today' || group === 'Yesterday' ? formatClock(time) : dayText(time, now);
}

/** The second line of a row: the state, else the time. */
export function entryDetail(entry: ActivityEntry, now: Date): string {
  if (entry.state !== null) {
    return entry.state;
  }
  return entry.time === null ? '' : activityTime(entry.time, now);
}

/** "22 December 18:42", with the year when it is not the year of now. */
export function receiptTime(time: Date, now: Date): string {
  return `${dayText(time, now)} ${formatClock(time)}`;
}

/** sats with its sign and no unit, as a row shows an amount. */
export function signedAmount(sats: bigint): string {
  const sign = sats > 0n ? '+' : sats < 0n ? '-' : '';
  return `${sign}${formatCoin(sats < 0n ? -sats : sats)}`;
}

const byTime = (a: ActivityEntry, b: ActivityEntry): number => {
  if (a.time && b.time) {
    return a.time.getTime() - b.time.getTime();
  }
  return a.time ? 1 : b.time ? -1 : 0;
};

/** The rows under headings: the pending rows, then the rest by day and month, newest first. */
export function groupEntries(entries: ActivityEntry[], now: Date): [string, ActivityEntry[]][] {
  const newest = (a: ActivityEntry, b: ActivityEntry) => byTime(b, a);
  const pending = entries.filter((e) => e.pending).sort(newest);
  const done = entries.filter((e) => !e.pending).sort(newest);
  const days = new Map<string, ActivityEntry[]>();
  for (const entry of done) {
    const heading = entry.time === null ? noTimeGroup : activityGroup(entry.time, now);
    days.set(heading, [...(days.get(heading) ?? []), entry]);
  }
  const groups: [string, ActivityEntry[]][] = pending.length ? [['Pending', pending]] : [];
  groups.push(...days.entries());
  return groups;
}

function holdsAmount(entry: ActivityEntry, text: string): boolean {
  const amounts = new Set([entry.sats < 0n ? -entry.sats : entry.sats]);
  if (entry.tx.feeSats !== undefined && entry.sats < 0n) {
    amounts.add(-entry.sats - entry.tx.feeSats);
  }
  return [...amounts].some((sats) => {
    const coin = `${sats / 100_000_000n}.${(sats % 100_000_000n).toString().padStart(8, '0')}`;
    return `${sats}`.includes(text) || coin.includes(text);
  });
}

/** True when query finds entry by its title, txid or amount. An amount with a sign finds only that direction. */
export function entryMatches(entry: ActivityEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '' || entry.title.toLowerCase().includes(q)) {
    return true;
  }
  const amount = q.replace(/[\s,]/g, '').replace(/^[-−+]/, '');
  if (/^[-−+][\d\s.,]*\d/.test(q) && !Number.isNaN(Number(amount))) {
    return q.startsWith('+') === entry.sats > 0n && holdsAmount(entry, amount);
  }
  return entry.tx.txid.includes(q) || (amount !== '' && !Number.isNaN(Number(amount)) && holdsAmount(entry, amount));
}

export type DateRange = { start: Date; end: Date };

export function filterEntries(
  entries: ActivityEntry[],
  { query, type, range }: { query: string; type: EntryType | null; range: DateRange | null },
): ActivityEntry[] {
  return entries.filter((e) => {
    if (type !== null && e.type !== type) {
      return false;
    }
    if (range !== null) {
      const end = new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() + 1);
      if (e.time === null || e.time < range.start || e.time >= end) {
        return false;
      }
    }
    return entryMatches(e, query);
  });
}

export type ActivitySort = 'date' | 'title' | 'status' | 'txid' | 'address' | 'amount';

export const activitySorts: { sort: ActivitySort; label: string }[] = [
  { sort: 'date', label: 'Date' },
  { sort: 'title', label: 'Title' },
  { sort: 'status', label: 'Status' },
  { sort: 'txid', label: 'TXID' },
  { sort: 'address', label: 'Address' },
  { sort: 'amount', label: 'Amount' },
];

const abs = (sats: bigint) => (sats < 0n ? -sats : sats);

/** The rows in the order of sort. Equal rows stand newest first. */
export function sortEntries(entries: ActivityEntry[], sort: ActivitySort, ascending: boolean): ActivityEntry[] {
  const order = (a: ActivityEntry, b: ActivityEntry): number => {
    switch (sort) {
      case 'date':
        return byTime(a, b);
      case 'title':
        return a.title.toLowerCase().localeCompare(b.title.toLowerCase());
      case 'status':
        return Number(!a.pending) - Number(!b.pending);
      case 'txid':
        return a.tx.txid < b.tx.txid ? -1 : a.tx.txid > b.tx.txid ? 1 : 0;
      case 'address':
        return 0;
      case 'amount':
        return abs(a.sats) < abs(b.sats) ? -1 : abs(a.sats) > abs(b.sats) ? 1 : 0;
    }
  };
  return [...entries].sort((a, b) => {
    const compared = ascending ? order(a, b) : order(b, a);
    return compared === 0 ? byTime(b, a) : compared;
  });
}

const pad = (n: number) => n.toString().padStart(2, '0');

function csvTime(time: Date): string {
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;
}

/** The rows as CSV rows, with a header. */
export function entriesCsvRows(entries: ActivityEntry[]): string[][] {
  return [
    ['Date', 'Activity', 'Status', 'TXID', 'Address', 'Amount (sats)', 'Fee (sats)', 'Mainchain fee (sats)', 'Note'],
    ...entries.map((e) => [
      e.time === null ? '' : csvTime(e.time),
      e.title,
      e.state ?? 'Confirmed',
      e.tx.txid,
      '',
      e.sats.toString(),
      e.tx.feeSats ? e.tx.feeSats.toString() : '',
      '',
      '',
    ]),
  ];
}

export function csvText(rows: string[][]): string {
  const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return rows.map((row) => row.map(cell).join(',')).join('\n');
}

/** What the transaction paid to others or brought in. A transaction that only paid its fee shows the fee. */
export function paidSats(net: bigint, fee: bigint): bigint {
  return net >= 0n || -net <= fee ? abs(net) : -net - fee;
}

export type ReceiptStepState = 'done' | 'current' | 'next' | 'failed';
export type ReceiptStep = { title: string; detail: string; state: ReceiptStepState };

/** The history of a wallet transaction. tip is the height of the chain, or null when it is not known. */
export function transactionSteps(tx: WalletTx, now: Date, tip: number | null): ReceiptStep[] {
  const time = tx.time ? receiptTime(new Date(tx.time * 1000), now) : '';
  const height = tx.blockHeight;
  const confirmed = height !== undefined;
  return [
    { title: tx.amountSats > 0n ? 'Seen by Your Node' : 'Sent', detail: time, state: 'done' },
    {
      title: 'Confirmed',
      detail:
        height === undefined
          ? 'Waits for the next block'
          : tip === null || tip < height
            ? ''
            : confirmationsText(tip - height + 1),
      state: confirmed ? 'done' : 'current',
    },
  ];
}
