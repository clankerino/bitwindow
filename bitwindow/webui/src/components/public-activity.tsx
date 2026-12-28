'use client';

import { type ReactNode, useId, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { ArrowDownIcon, ArrowUpIcon, ExternalLinkIcon, MinusIcon, SearchIcon } from '@/components/icons';
import { walletErrorText } from '@/components/onboarding';
import { Menu, TextInput } from '@/components/ui';
import { formatCoin, formatSubunits, groupThousands, shortId } from '@/lib/format';
import { walletPath } from '@/lib/l1';
import {
  type ActivityEntry,
  type ActivitySort,
  activitySorts,
  csvText,
  type DateRange,
  type EntryType,
  entriesCsvRows,
  entryDetail,
  entryTypes,
  filterEntries,
  groupEntries,
  paidSats,
  signedAmount,
  sortEntries,
  transactionSteps,
  walletEntries,
} from '@/lib/public-activity';
import {
  CopyNotice,
  ModernAmount,
  ModernCard,
  ModernCardError,
  ModernColumns,
  ModernEmpty,
  ModernGroupTitle,
  ModernLink,
  ModernPanel,
  ModernRoundButton,
  ModernRow,
  ModernSectionHead,
  ModernValueRow,
  ReceiptHistory,
  useCopy,
  useWide,
} from '@/lib/public-modern';
import { useNetwork, useSync } from '@/lib/queries';
import type { ChainId } from '@/lib/wallet';
import { useWalletBalance, useWalletTransactions } from '@/lib/wallet-hooks';

/** The rows of the wallet of chain, with the state of their read. */
export function useActivityEntries(chain: ChainId) {
  const txs = useWalletTransactions(chain);
  return {
    entries: txs.data ? walletEntries(txs.data) : [],
    loading: txs.isPending && txs.fetchStatus !== 'idle',
    error: txs.error ? walletErrorText(txs.error) : null,
  };
}

/** One row of an Activity list. */
export function ActivityRow({ entry, now, onOpen }: { entry: ActivityEntry; now: Date; onOpen: () => void }) {
  const { ticker } = useNetwork();
  return (
    <ModernRow
      icon={entry.sats > 0n ? <ArrowDownIcon size={18} /> : <ArrowUpIcon size={18} />}
      accent={entry.pending}
      title={entry.title}
      subtitle={entryDetail(entry, now)}
      trailing={<ModernAmount value={signedAmount(entry.sats)} detail={ticker.symbol} />}
      onClick={onOpen}
    />
  );
}

const cardRows = 6;

/** The last rows of a chain, for its Home page. */
export function ActivityCard({
  chain,
  seeAll = walletPath,
  onOpen,
}: {
  chain: ChainId;
  seeAll?: string;
  onOpen: (entry: ActivityEntry) => void;
}) {
  const { entries, loading, error } = useActivityEntries(chain);
  const now = new Date();
  let left = cardRows;
  const rows: ReactNode[] = [];
  for (const [heading, group] of groupEntries(entries, now)) {
    if (left === 0) {
      break;
    }
    rows.push(<ModernGroupTitle key={`h:${heading}`} text={heading} />);
    for (const entry of group.slice(0, left)) {
      rows.push(<ActivityRow key={entry.id} entry={entry} now={now} onOpen={() => onOpen(entry)} />);
      left--;
    }
  }
  return (
    <ModernCard label="Activity">
      <ModernSectionHead title="Activity" actions={<ModernLink label="See All ›" href={seeAll} />} />
      {error && <ModernCardError error={error} />}
      {loading ? (
        <p className="py-6 text-center text-[16px] text-ink-2">Waiting for the wallet history</p>
      ) : rows.length === 0 ? (
        <ModernEmpty text="No activity yet" />
      ) : (
        <div className="flex flex-col">{rows}</div>
      )}
    </ModernCard>
  );
}

/** The receipt of a wallet transaction. */
export function TransactionReceipt({ entry, onClose }: { entry: ActivityEntry; onClose: () => void }) {
  const { ticker } = useNetwork();
  const tip = useSync().data?.mainchain?.blocks ?? null;
  const { notice, copy } = useCopy();
  const tx = entry.tx;
  const net = tx.amountSats;
  const fee = tx.feeSats ?? 0n;
  const paid = paidSats(net, fee);
  const amount = formatCoin(paid, ticker.symbol);
  const feeOnly = net < 0n && -net <= fee;
  const now = new Date();
  return (
    <ModernPanel title="" label="Receipt" onClose={onClose}>
      <div className="h-4" />
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white">
        {net > 0n ? <ArrowDownIcon size={24} /> : <ArrowUpIcon size={24} />}
      </span>
      <div className="h-5" />
      <p className="text-[28px] leading-[1.2] break-words">
        {feeOnly ? `Paid ${amount} in fees` : `${net > 0n ? 'Received' : 'Sent'} ${amount}`}
      </p>
      <div className="h-4" />
      <ModernValueRow label="Amount" value={formatSubunits(paid, ticker.subunit)} />
      {fee > 0n && <ModernValueRow label="Fee" value={formatCoin(fee, ticker.symbol)} />}
      {tx.blockHeight !== undefined && <ModernValueRow label="Block" value={groupThousands(tx.blockHeight)} />}
      <ModernValueRow label="TXID" value={shortId(tx.txid)} onClick={() => copy('TXID', tx.txid)} />
      <ModernGroupTitle text="History" />
      <div className="h-2" />
      <ReceiptHistory steps={transactionSteps(tx, now, tip)} />
      <CopyNotice notice={notice} />
    </ModernPanel>
  );
}

function WalletSummary({ chain }: { chain: ChainId }) {
  const { ticker } = useNetwork();
  const balance = useWalletBalance(chain);
  const text = (sats: bigint | undefined) => (sats === undefined ? '-' : formatCoin(sats, ticker.symbol));
  return (
    <div className="flex flex-col">
      {balance.error && <ModernCardError error={walletErrorText(balance.error)} />}
      <ModernValueRow label="Balance" value={text(balance.data?.confirmedSats)} />
      <ModernValueRow label="Unconfirmed" value={text(balance.data?.pendingSats)} />
    </div>
  );
}

function DateRangeDialog({ onPick, onClose }: { onPick: (range: DateRange) => void; onClose: () => void }) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const ids = useId();
  const day = (text: string) => {
    const [y, m, d] = text.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const ready = start !== '' && end !== '' && start <= end;
  return (
    <Dialog
      title="Date Range"
      className="w-[400px]"
      onClose={onClose}
      onSubmit={() => {
        if (ready) {
          onPick({ start: day(start), end: day(end) });
        }
      }}
    >
      <div className="flex flex-col gap-1 text-[14px]">
        <label htmlFor={`${ids}-start`}>First Day</label>
        <TextInput id={`${ids}-start`} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1 text-[14px]">
        <label htmlFor={`${ids}-end`}>Last Day</label>
        <TextInput id={`${ids}-end`} type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <button
        type="submit"
        disabled={!ready}
        className="flex h-[52px] items-center justify-center rounded-full bg-ink text-[16px] font-semibold text-surface disabled:bg-sunken disabled:text-ink-2"
      >
        Done
      </button>
    </Dialog>
  );
}

function rangeText(range: DateRange): string {
  const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day(range.start)} – ${day(range.end)}`;
}

function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Clear ${label}`}
      className="flex h-8 items-center gap-2 rounded-full bg-canvas px-3 text-[14px]"
      onClick={onClear}
    >
      {label}
      <MinusIcon size={12} />
    </button>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The Activity page of a chain: every row under day headings, with a search, filters and a CSV export. */
export function ActivityView({ chain }: { chain: ChainId }) {
  const { entries, loading, error } = useActivityEntries(chain);
  const wide = useWide();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [type, setType] = useState<EntryType | null>(null);
  const [range, setRange] = useState<DateRange | null>(null);
  const [picking, setPicking] = useState(false);
  const [sort, setSort] = useState<ActivitySort>('date');
  const [ascending, setAscending] = useState(false);
  const [open, setOpen] = useState<ActivityEntry | null>(null);
  const [summary, setSummary] = useState(false);
  const now = new Date();
  const shown = sortEntries(filterEntries(entries, { query, type, range }), sort, ascending);
  const lines: (string | ActivityEntry)[] =
    sort === 'date' && !ascending ? groupEntries(shown, now).flatMap(([heading, group]) => [heading, ...group]) : shown;
  const sortBy = (next: ActivitySort) => {
    setAscending(next !== sort || !ascending);
    setSort(next);
  };
  const items = [
    ...[null, ...entryTypes.map((t) => t.type)].map((t) => ({
      label: t === null ? 'All Types' : (entryTypes.find((e) => e.type === t)?.label ?? ''),
      checked: t === type,
      onSelect: () => setType(t),
    })),
    { label: 'Date Range', checked: range !== null, onSelect: () => setPicking(true) },
    ...activitySorts.map((s) => ({
      label: s.sort === sort ? `Sort by ${s.label} ${ascending ? '↑' : '↓'}` : `Sort by ${s.label}`,
      checked: s.sort === sort,
      onSelect: () => sortBy(s.sort),
    })),
    ...(wide ? [] : [{ label: 'Your Wallet', onSelect: () => setSummary(true) }]),
  ];
  const panel = open ? (
    <TransactionReceipt entry={open} onClose={() => setOpen(null)} />
  ) : summary && !wide ? (
    <ModernPanel title="Your Wallet" onClose={() => setSummary(false)}>
      <WalletSummary chain={chain} />
    </ModernPanel>
  ) : undefined;
  const main = (
    <ModernCard label="Activity">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-[28px]">Activity</h1>
        <ModernRoundButton
          label="Export CSV"
          icon={<ExternalLinkIcon size={18} />}
          onCard
          onClick={() => download('bitwindow-activity.csv', csvText(entriesCsvRows(shown)))}
        />
        <ModernRoundButton
          label="Search"
          icon={<SearchIcon size={18} />}
          onCard
          pressed={searching}
          onClick={() => {
            setSearching(!searching);
            setQuery('');
          }}
        />
        <Menu
          items={items}
          trigger={(toggle) => (
            <ModernRoundButton label="Filter" icon={<FilterIcon />} onCard onClick={toggle} />
          )}
        />
      </div>
      {searching && (
        <div className="pt-3">
          <TextInput
            autoFocus
            aria-label="Search activity"
            placeholder="Search txid, address, amount, note or name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      {(type !== null || range !== null) && (
        <div className="flex flex-wrap gap-2 pt-3">
          {type !== null && (
            <FilterPill label={entryTypes.find((e) => e.type === type)?.label ?? ''} onClear={() => setType(null)} />
          )}
          {range !== null && <FilterPill label={rangeText(range)} onClear={() => setRange(null)} />}
        </div>
      )}
      <div className="h-2" />
      {error && <ModernCardError error={error} />}
      {loading ? (
        <p className="py-6 text-center text-[16px] text-ink-2">Waiting for the wallet history</p>
      ) : lines.length === 0 ? (
        <ModernEmpty text={entries.length === 0 ? 'No activity yet' : 'No activity matches'} />
      ) : (
        <div className="flex flex-col">
          {lines.map((line) =>
            typeof line === 'string' ? (
              <ModernGroupTitle key={`h:${line}`} text={line} />
            ) : (
              <ActivityRow key={line.id} entry={line} now={now} onOpen={() => setOpen(line)} />
            ),
          )}
        </div>
      )}
      {picking && (
        <DateRangeDialog
          onClose={() => setPicking(false)}
          onPick={(picked) => {
            setRange(picked);
            setPicking(false);
          }}
        />
      )}
    </ModernCard>
  );
  return (
    <ModernColumns
      main={main}
      side={
        <ModernCard title="Your Wallet">
          <WalletSummary chain={chain} />
        </ModernCard>
      }
      panel={panel}
      onClosePanel={() => {
        setOpen(null);
        setSummary(false);
      }}
    />
  );
}

function FilterIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
      <path d="M222,128a6,6,0,0,1-6,6H40a6,6,0,0,1,0-12H216A6,6,0,0,1,222,128ZM40,70H216a6,6,0,0,0,0-12H40a6,6,0,0,0,0,12ZM216,186H40a6,6,0,0,0,0,12H216a6,6,0,0,0,0-12Z" />
    </svg>
  );
}

/** The Activity page of L1. */
export function PublicActivity() {
  return <ActivityView chain="l1" />;
}

