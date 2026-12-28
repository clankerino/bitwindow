'use client';

import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { ArrowDownIcon, ArrowsLeftRightIcon, ArrowUpIcon, CaretRightIcon, StackIcon } from '@/components/icons';
import { walletErrorText } from '@/components/onboarding';
import { ActivityCard, TransactionReceipt } from '@/components/public-activity';
import { cx } from '@/components/ui';
import { formatCoin, formatSubunits } from '@/lib/format';
import { walletNetworkName } from '@/lib/mode';
import { drivechainPath } from '@/lib/nav';
import { usePrice } from '@/lib/overview-queries';
import { barPrice } from '@/lib/price';
import type { ActivityEntry } from '@/lib/public-activity';
import { ModernColumns } from '@/lib/public-modern';
import { useNetwork } from '@/lib/queries';
import { sidechainsOnNetwork } from '@/lib/sidechains';
import { useWalletBalance } from '@/lib/wallet-hooks';

/** A large round button with its name under it. */
export function ModernAction({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link href={href} className="flex w-[76px] flex-col items-center text-[14px] sm:w-[88px]">
      <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-surface text-ink sm:h-[72px] sm:w-[72px]">
        {icon}
      </span>
      <span className="mt-2.5">{label}</span>
    </Link>
  );
}

/** The total of the wallet on every chain. */
export function AllChainsCard({ sidechains }: { sidechains: boolean }) {
  const { ticker } = useNetwork();
  const l1 = useWalletBalance('l1');
  const thunder = useWalletBalance('thunder');
  const total =
    l1.data && thunder.data ? formatCoin(l1.data.confirmedSats + thunder.data.confirmedSats, ticker.symbol) : '-';
  const body = (
    <>
      <StackIcon size={20} className="shrink-0" />
      <span className="flex-1 text-[16px]">All Chains</span>
      <span className="text-[16px] whitespace-nowrap">{total}</span>
      {sidechains && <CaretRightIcon size={14} className="shrink-0 text-ink-2" />}
    </>
  );
  const className = 'flex w-full items-center gap-3 rounded-panel bg-surface p-5 text-left';
  return sidechains ? (
    <Link href={drivechainPath} aria-label="All Chains" className={className}>
      {body}
    </Link>
  ) : (
    <section aria-label="All Chains" className={className}>
      {body}
    </section>
  );
}

/** The top of the L1 Home page: the balance in both units, the price, the round actions and the total of all chains. */
export function ModernHomeHero() {
  const { ticker } = useNetwork();
  const balance = useWalletBalance('l1');
  const { price, symbol } = usePrice();
  const sidechains = sidechainsOnNetwork(walletNetworkName);
  const confirmed = balance.data?.confirmedSats;
  const pending = balance.data?.pendingSats ?? 0n;
  const loading = balance.isPending && !balance.error;
  const priceText = barPrice(price, symbol);
  const error = balance.error ? walletErrorText(balance.error) : null;
  return (
    <section aria-label="Balance" className="flex flex-col items-stretch text-center">
      <div className="h-4" />
      <div
        title={error ? `Could not read the balance: ${error}` : undefined}
        className={cx('text-[42px] leading-[1.15] font-semibold sm:text-[48px]', loading && 'animate-pulse text-ink-2')}
      >
        {confirmed === undefined ? (loading ? formatCoin(0n, ticker.symbol) : '-') : formatCoin(confirmed, ticker.symbol)}
      </div>
      <div className="h-1.5" />
      <div className="flex flex-wrap items-center justify-center text-[16px] text-ink-2">
        {confirmed !== undefined && <span>{formatSubunits(confirmed, ticker.subunit)}</span>}
        {priceText && <span>{`${confirmed === undefined ? '' : ' · '}${priceText}`}</span>}
      </div>
      {confirmed !== undefined && pending > 0n && (
        <>
          <div className="h-1" />
          <div className="text-[14px] text-ink-2">{`${formatCoin(pending, ticker.symbol)} unconfirmed`}</div>
        </>
      )}
      <div className="h-7" />
      <div className="flex justify-center gap-1 sm:gap-4">
        <ModernAction href="/send" label="Send" icon={<ArrowUpIcon size={20} />} />
        <ModernAction href="/receive" label="Receive" icon={<ArrowDownIcon size={20} />} />
        {sidechains && <ModernAction href={drivechainPath} label="Move" icon={<ArrowsLeftRightIcon size={20} />} />}
      </div>
      <div className="h-7" />
      <div className="text-left">
        <AllChainsCard sidechains={sidechains} />
      </div>
    </section>
  );
}

/** The Home page of L1 in public mode: the balance, and the last activity beside it. panel shows in its place. */
export function PublicHome({ panel, onClosePanel }: { panel?: ReactNode; onClosePanel?: () => void }) {
  const [open, setOpen] = useState<ActivityEntry | null>(null);
  const receipt = open ? <TransactionReceipt entry={open} onClose={() => setOpen(null)} /> : undefined;
  return (
    <ModernColumns
      main={<ModernHomeHero />}
      side={<ActivityCard chain="l1" onOpen={setOpen} />}
      panel={panel ?? receipt}
      onClosePanel={panel ? onClosePanel : () => setOpen(null)}
    />
  );
}
