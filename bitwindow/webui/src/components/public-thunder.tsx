'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useState, } from 'react';
import { ChainIcon } from '@/components/chain-icon';
import {
  ArrowDownIcon,
  ArrowsLeftRightIcon,
  ArrowUpIcon,
  CaretRightIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  StackIcon,
} from '@/components/icons';
import { walletErrorText } from '@/components/onboarding';
import { ActivityCard, ActivityView, TransactionReceipt } from '@/components/public-activity';
import { AllChainsCard } from '@/components/public-home';
import { QrCode } from '@/components/receive';
import { copyText, cx } from '@/components/ui';
import { NotInMode } from '@/components/wallet-pages';
import { coinInputText, formatCoin, formatSubunits, parseCoin, shortId } from '@/lib/format';
import { chainInMode, walletNetworkName } from '@/lib/mode';
import { chainActivityPath } from '@/lib/nav';
import { usePhone } from '@/lib/phone';
import type { ActivityEntry } from '@/lib/public-activity';
import { useWide } from '@/lib/public-modern';
import {
  balanceAfter,
  maxAfterFees,
  slowTime,
  type ThunderPanel,
  thunderPanel,
  thunderPanelHref,
} from '@/lib/public-thunder';
import { useNetwork } from '@/lib/queries';
import { sidechainDepositFeeSats, sideFeeSats, withdrawMainFeeSats } from '@/lib/sidechains';
import type { Wallet } from '@/lib/wallet';
import {
  useReceiveAddress,
  useRefreshWallet,
  useWallet,
  useWalletBalance,
} from '@/lib/wallet-hooks';

const thunderSlot = 9;
const chainName = 'Thunder';
function useTicker() {
  const { ticker } = useNetwork();
  return {
    ticker,
    coin: (sats: bigint) => formatCoin(sats, ticker.symbol),
  };
}

function IconCircle({ icon, accent = false, size = 44 }: { icon: ReactNode; accent?: boolean; size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full',
        accent ? 'bg-accent text-white' : 'bg-canvas text-ink',
      )}
    >
      {icon}
    </span>
  );
}

function PanelButton({
  children,
  secondary = false,
  busy = false,
  disabled = false,
  onClick,
}: {
  children: ReactNode;
  secondary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className={cx(
        'h-[52px] w-full rounded-full text-[16px] font-semibold',
        disabled && !busy ? 'bg-sunken text-ink-2' : secondary ? 'bg-canvas text-ink' : 'bg-ink text-surface',
      )}
    >
      {busy ? 'Wait' : children}
    </button>
  );
}

function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="py-1.5 text-[14px] font-semibold">
      {children}
    </button>
  );
}

function FormError({ text }: { text: string }) {
  return (
    <p role="alert" className="pb-3 text-center text-[14px] text-negative">
      {text}
    </p>
  );
}

function SumRow({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="text-ink-2">{label}</span>
      <span className="min-w-0 flex-1 text-right">{value}</span>
      {onClick && <CaretRightIcon size={12} className="shrink-0 rotate-90 text-ink-2" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-4 py-2 text-left text-[16px]">
      {body}
    </button>
  ) : (
    <div className="flex items-center gap-4 py-2 text-[16px]">{body}</div>
  );
}

function ValueRow({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-start gap-4 py-2 text-left text-[14px]"
    >
      <span className="max-w-[60%] text-ink-2">{label}</span>
      <span className="min-w-0 flex-1 text-right break-all">{value}</span>
    </button>
  );
}

function FactRow({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <IconCircle icon={icon} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px]">{title}</span>
        {subtitle && <span className="text-[14px] text-ink-2">{subtitle}</span>}
      </div>
    </div>
  );
}

/** An address in groups of four characters, in turn black and grey. */
function GroupedAddress({ address, center = false }: { address: string; center?: boolean }) {
  const chunks = address.match(/.{1,4}/g) ?? [];
  return (
    <span className={cx('flex flex-wrap gap-x-1 text-[16px] leading-[1.5]', center && 'justify-center')}>
      <span className="sr-only">{address}</span>
      {chunks.map((chunk, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the chunks of one address have a fixed order.
        <span key={i} aria-hidden className={i % 2 === 0 ? 'text-ink' : 'text-ink-2'}>
          {chunk}
        </span>
      ))}
    </span>
  );
}

function FieldRow({
  id,
  icon,
  label,
  hint,
  value,
  onChange,
  detail,
}: {
  id: string;
  icon: ReactNode;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  detail?: string;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <IconCircle icon={icon} />
      <div className="flex min-w-0 flex-1 flex-col">
        <label htmlFor={id} className="text-[16px]">
          {label}
        </label>
        <input
          id={id}
          value={value}
          placeholder={hint}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent text-[14px] leading-[1.35] outline-none placeholder:text-ink-2"
        />
        {detail && <span className="text-[13px] text-ink-2">{detail}</span>}
      </div>
      {value === '' ? (
        <TextLink onClick={() => void navigator.clipboard.readText().then((text) => onChange(text.trim()))}>
          Paste
        </TextLink>
      ) : (
        <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange('')} className="p-2 text-ink-2">
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  );
}

function AmountField({ text, onText, onMax }: { text: string; onText: (text: string) => void; onMax: (() => void) | null }) {
  const { ticker } = useTicker();
  const sats = parseCoin(text) ?? 0n;
  return (
    <div className="flex flex-col items-center pt-3 pb-5">
      <div className="flex items-baseline justify-center gap-2.5 text-[40px] leading-[1.25] font-semibold">
        <input
          aria-label="Amount"
          inputMode="decimal"
          value={text}
          placeholder="0"
          onChange={(e) => onText(e.target.value)}
          size={Math.max(text.length, 1)}
          className="min-w-[1ch] bg-transparent text-center outline-none placeholder:text-ink-2/50"
        />
        <span>{ticker.symbol}</span>
      </div>
      <div className="mt-1 flex items-center justify-center gap-4 text-[16px]">
        <span className="text-ink-2">{formatSubunits(sats, ticker.subunit)}</span>
        {onMax && <TextLink onClick={onMax}>Max</TextLink>}
      </div>
    </div>
  );
}

/** A panel beside the page: a close button, the title, the rows, and the footer under them. */
function Panel({
  title,
  onClose,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title || 'Done'} className="flex flex-col rounded-panel bg-surface">
      <div className="flex items-center px-5 py-4">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas"
        >
          <CloseIcon size={16} />
        </button>
        <h2 className="min-w-0 flex-1 px-3 text-center text-[18px] font-semibold">{title}</h2>
        <span className="h-11 w-11 shrink-0" />
      </div>
      <div className="flex flex-col px-5 pb-5">{children}</div>
      <div className="flex flex-col px-5 pb-5">{footer}</div>
    </section>
  );
}

function DonePanel({ title, address, rows, onClose }: { title: string; address?: string; rows: ReactNode; onClose: () => void }) {
  return (
    <Panel title="" onClose={onClose} footer={<PanelButton onClick={onClose}>Done</PanelButton>}>
      <div className="flex flex-col pt-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-positive text-white">
          <CheckIcon size={24} />
        </span>
        <h3 className="mt-5 text-[28px] leading-tight">{title}</h3>
        {address && (
          <div className="mt-2">
            <GroupedAddress address={address} />
          </div>
        )}
        <div className="mt-4 flex flex-col">{rows}</div>
      </div>
    </Panel>
  );
}

function useSpend() {
  const refresh = useRefreshWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txid, setTxid] = useState<string | null>(null);
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      setTxid(await action());
      await refresh();
    } catch (err) {
      setError(walletErrorText(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, txid, run };
}

function TxidRow({ txid }: { txid: string }) {
  return <ValueRow label="TXID" value={shortId(txid)} onClick={() => void copyText(txid)} />;
}

function ThunderSendPanel({ wallet, onClose }: { wallet: Wallet; onClose: () => void }) {
  const { coin } = useTicker();
  const balance = useWalletBalance('thunder');
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const spend = useSpend();
  const sats = parseCoin(amount);
  const available = balance.data?.confirmedSats ?? null;
  const max = available === null ? null : maxAfterFees(available, sideFeeSats);
  const over = max !== null && sats !== null && sats > max;
  const after = available === null ? null : balanceAfter(available, sats, sideFeeSats);
  if (spend.txid && sats !== null) {
    return (
      <DonePanel title={`Sent ${coin(sats)} to`} address={to.trim()} rows={<TxidRow txid={spend.txid} />} onClose={onClose} />
    );
  }
  const error = spend.error ?? (balance.error ? walletErrorText(balance.error) : null);
  return (
    <Panel
      title="Send"
      onClose={onClose}
      footer={
        <>
          <SumRow label="Balance After" value={after === null ? '—' : coin(after)} />
          <div className="h-3" />
          {error && <FormError text={error} />}
          {over && max !== null && <FormError text={`You can send ${coin(max)} at most.`} />}
          <PanelButton
            busy={spend.busy}
            disabled={to.trim() === '' || after === null}
            onClick={() => void spend.run(() => wallet.send('thunder', to.trim(), sats as bigint))}
          >
            Send
          </PanelButton>
        </>
      }
    >
      <AmountField text={amount} onText={setAmount} onMax={max !== null && max > 0n ? () => setAmount(coinInputText(max)) : null} />
      <FieldRow
        id="thunder-send-to"
        icon={<ArrowUpIcon size={18} />}
        label="To"
        hint={`Enter a ${chainName} address`}
        value={to}
        onChange={setTo}
      />
      <FactRow icon={<ClockIcon size={18} />} title="Fee" subtitle={coin(sideFeeSats)} />
    </Panel>
  );
}

function ThunderReceivePanel({ onClose }: { onClose: () => void }) {
  const address = useReceiveAddress('thunder');
  const [reading, setReading] = useState(false);
  const value = address.data ?? null;
  return (
    <Panel
      title="Receive"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <PanelButton disabled={value === null} onClick={() => void copyText(value as string)}>
            Copy
          </PanelButton>
          <PanelButton
            secondary
            busy={reading}
            onClick={() => {
              setReading(true);
              void address.next().finally(() => setReading(false));
            }}
          >
            New Address
          </PanelButton>
        </div>
      }
    >
      <div className="flex flex-col items-center pt-1">
        {value ? (
          <div className="rounded-card bg-white p-3 text-black">
            <QrCode text={value} size={190} />
          </div>
        ) : (
          <div className="flex h-[214px] w-[214px] items-center justify-center text-center text-[14px] text-negative">
            {address.error ? walletErrorText(address.error) : ''}
          </div>
        )}
        <div className="h-4" />
        {value && (
          <button type="button" aria-label="Copy the address" onClick={() => void copyText(value)} className="mb-4">
            <GroupedAddress address={value} center />
          </button>
        )}
        <p className="text-center text-[14px] text-ink-2">{`Send only ${chainName} coins to this address.`}</p>
      </div>
    </Panel>
  );
}

function MoveBox({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[16px] bg-canvas p-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px]">{title}</span>
        <span className="text-[14px] text-ink-2">{subtitle}</span>
      </div>
    </div>
  );
}

function SpeedCard({
  title,
  time,
  detail,
  selected,
  onClick,
}: {
  title: string;
  time: string;
  detail: string;
  selected: boolean;
  onClick: (() => void) | null;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={!onClick}
      onClick={onClick ?? undefined}
      className={cx(
        'flex flex-1 flex-col gap-0.5 rounded-[16px] border px-3 py-3.5 text-left',
        selected ? 'border-canvas bg-canvas' : 'border-line',
        !onClick && 'opacity-45',
      )}
    >
      <span className="flex items-center text-[16px] font-semibold">
        <span className="flex-1">{title}</span>
        {selected && <CheckIcon size={16} />}
      </span>
      <span className="text-[14px]">{time}</span>
      <span className="text-[14px] text-ink-2">{detail}</span>
    </button>
  );
}

function ThunderMovePanel({ wallet, onClose }: { wallet: Wallet; onClose: () => void }) {
  const { ticker, coin } = useTicker();
  const thunder = useWalletBalance('thunder');
  const l1 = useWalletBalance('l1');
  const [deposit, setDeposit] = useState(false);
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [filled, setFilled] = useState<string | null>(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const spend = useSpend();
  const [moved, setMoved] = useState<{ sats: bigint; to: string; arrives: string } | null>(null);

  useEffect(() => {
    let live = true;
    setAddress('');
    setFilled(null);
    setAddressOpen(false);
    setAddressError(null);
    void wallet.receiveAddress(deposit ? 'thunder' : 'l1').then(
      (own) => {
        if (live) {
          setAddress(own);
          setFilled(own);
        }
      },
      (err) => {
        if (live) {
          setAddressError(walletErrorText(err));
        }
      },
    );
    return () => {
      live = false;
    };
  }, [wallet, deposit]);

  const sats = parseCoin(amount);
  const chainSats = thunder.data?.confirmedSats ?? null;
  const l1Sats = l1.data?.confirmedSats ?? null;
  const fees = deposit ? sidechainDepositFeeSats : sideFeeSats + withdrawMainFeeSats;
  const source = deposit ? l1Sats : chainSats;
  const max = source === null ? null : maxAfterFees(source, fees);
  const over = max !== null && sats !== null && sats > max;
  const blocker = over && max !== null ? `You can move ${coin(max)} at most.` : null;
  const error = spend.error ?? (thunder.error ?? l1.error ? walletErrorText(thunder.error ?? l1.error) : null);
  const canMove = !spend.busy && blocker === null && sats !== null && sats > 0n && address.trim() !== '';

  if (spend.txid && moved) {
    return (
      <DonePanel
        title={`${coin(moved.sats)} is on the way to ${moved.to}`}
        rows={
          <>
            <ValueRow label="Arrives" value={moved.arrives} />
            <TxidRow txid={spend.txid} />
          </>
        }
        onClose={onClose}
      />
    );
  }

  const chainBox = (
    <MoveBox
      key="chain"
      icon={<ChainIcon name="thunder" size={18} />}
      title={chainName}
      subtitle={chainSats === null ? '—' : coin(chainSats)}
    />
  );
  const l1Box = <MoveBox key="l1" icon={<StackIcon size={18} />} title={ticker.name} subtitle={l1Sats === null ? '—' : coin(l1Sats)} />;
  const note = deposit ? `${chainName} adds the coins after about 2 blocks.` : 'You cannot cancel a slow withdrawal.';
  const move = () => {
    const value = sats as bigint;
    const to = address.trim();
    setMoved({
      sats: value,
      to: deposit ? chainName : ticker.name,
      arrives: deposit ? 'After about 2 blocks' : slowTime(walletNetworkName),
    });
    void spend.run(() =>
      deposit
        ? wallet.depositToSidechain(thunderSlot, to, value, sidechainDepositFeeSats)
        : wallet.withdrawFromSidechain('thunder', to, value, sideFeeSats, withdrawMainFeeSats),
    );
  };

  return (
    <Panel
      title="Move"
      onClose={onClose}
      footer={
        <>
          <p className="text-center text-[14px]">{note}</p>
          <div className="h-3" />
          {(blocker ?? error) && <FormError text={(blocker ?? error) as string} />}
          <PanelButton busy={spend.busy} disabled={!canMove} onClick={move}>
            Move
          </PanelButton>
        </>
      }
    >
      <AmountField text={amount} onText={setAmount} onMax={max !== null && max > 0n ? () => setAmount(coinInputText(max)) : null} />
      <div className="relative flex flex-col gap-2">
        {deposit ? [l1Box, chainBox] : [chainBox, l1Box]}
        <button
          type="button"
          aria-label="Change Direction"
          onClick={() => setDeposit((d) => !d)}
          className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface"
        >
          <ArrowsLeftRightIcon size={16} className="rotate-90" />
        </button>
      </div>
      <div className="h-4" />
      {!deposit && (
        <>
          <div className="flex gap-2">
            <SpeedCard title="Fast" time="In minutes" detail={`Not for ${chainName}`} selected={false} onClick={null} />
            <SpeedCard
              title="Slow"
              time={slowTime(walletNetworkName)}
              detail={`Fee ${coin(sideFeeSats + withdrawMainFeeSats)}`}
              selected
              onClick={() => {}}
            />
          </div>
          <div className="h-4" />
          <SumRow label="Sidechain Fee" value={coin(sideFeeSats)} />
        </>
      )}
      <SumRow label="Mainchain Fee" value={coin(deposit ? sidechainDepositFeeSats : withdrawMainFeeSats)} />
      {!addressOpen && address !== '' && address === filled ? (
        <SumRow label="To Address" value={shortId(address, 6)} onClick={() => setAddressOpen(true)} />
      ) : (
        <FieldRow
          id="thunder-move-to"
          icon={<ArrowDownIcon size={18} />}
          label="To Address"
          hint={deposit ? `s${thunderSlot}_…` : `Enter an ${ticker.name} address`}
          value={address}
          onChange={setAddress}
          detail={addressError ?? (filled === null ? 'Waiting for an address' : undefined)}
        />
      )}
    </Panel>
  );
}

function RoundAction({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-[88px] flex-col items-center gap-2.5 text-[14px]">
      <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-surface text-ink sm:h-[72px] sm:w-[72px]">
        {icon}
      </span>
      {label}
    </button>
  );
}

function ThunderHero({ onOpen }: { onOpen: (panel: ThunderPanel) => void }) {
  const { ticker, coin } = useTicker();
  const balance = useWalletBalance('thunder');
  const confirmed = balance.data?.confirmedSats;
  const pending = balance.data?.pendingSats ?? 0n;
  const error = balance.error ? walletErrorText(balance.error) : null;
  return (
    <section aria-label="Balance" className="flex flex-col items-center pt-4 text-center">
      <div
        title={error ? `Could not read the balance: ${error}` : undefined}
        className="text-[42px] leading-[1.15] font-semibold sm:text-[48px]"
      >
        {confirmed === undefined ? (balance.isPending && !error ? `Waiting for ${chainName}` : '-') : coin(confirmed)}
      </div>
      {confirmed !== undefined && (
        <div className="mt-1.5 text-[16px] text-ink-2">{formatSubunits(confirmed, ticker.subunit)}</div>
      )}
      {pending > 0n && <div className="mt-1 text-[14px] text-ink-2">{`${coin(pending)} pending`}</div>}
      <div className="mt-7 flex justify-center gap-4">
        <RoundAction label="Send" icon={<ArrowUpIcon size={20} />} onClick={() => onOpen('send')} />
        <RoundAction label="Receive" icon={<ArrowDownIcon size={20} />} onClick={() => onOpen('receive')} />
        <RoundAction label="Move" icon={<ArrowsLeftRightIcon size={20} />} onClick={() => onOpen('move')} />
      </div>
      <div className="mt-7 w-full">
        <AllChainsCard sidechains />
      </div>
    </section>
  );
}


function ThunderPanelView({ panel, onClose }: { panel: ThunderPanel; onClose: () => void }) {
  const wallet = useWallet();
  if (panel === 'receive') {
    return <ThunderReceivePanel onClose={onClose} />;
  }
  if (!wallet) {
    return null;
  }
  return panel === 'send' ? (
    <ThunderSendPanel wallet={wallet} onClose={onClose} />
  ) : (
    <ThunderMovePanel wallet={wallet} onClose={onClose} />
  );
}

/** The Home page of Thunder in public mode: the balance and the round actions, with the activity or a panel beside it. */
export function PublicThunderHome() {
  const router = useRouter();
  const panel = thunderPanel(useSearchParams().get('panel'));
  const [entry, setEntry] = useState<ActivityEntry | null>(null);
  const receipt = entry ? <TransactionReceipt entry={entry} onClose={() => setEntry(null)} /> : null;
  const activity = <ActivityCard chain="thunder" seeAll={chainActivityPath('thunder')} onOpen={setEntry} />;
  const phone = usePhone();
  const wide = useWide();
  const open = (next: ThunderPanel) => router.push(thunderPanelHref(next));
  const close = () => router.replace(thunderPanelHref(null));
  const panelView = panel ? <ThunderPanelView key={panel} panel={panel} onClose={close} /> : null;
  if (phone && panelView) {
    return <div className="mx-auto w-full max-w-[560px]">{panelView}</div>;
  }
  const hero = <ThunderHero onOpen={open} />;
  if (wide) {
    return (
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">{hero}</div>
        <aside className="shrink-0" style={{ width: 'clamp(384px, calc((100% - 16px) / 3), 480px)' }}>
          {panelView ?? receipt ?? activity}
        </aside>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {hero}
      {(panelView ?? receipt) && (
        <div className="fixed inset-0 z-40">
          <button type="button" aria-label="Close panel"
            className="absolute inset-0 h-full w-full cursor-default"
            onClick={() => (panelView ? close() : setEntry(null))}
          />
          <div className="absolute top-4 right-4 w-[384px] max-w-[calc(100%-32px)] shadow-[0_8px_32px_rgba(0,0,0,0.2)]">
            {panelView ?? receipt}
          </div>
        </div>
      )}
    </div>
  );
}

/** The sidechain page of public mode. Only Thunder has one. */
export function PublicChainPage() {
  const params = useSearchParams();
  const name = params.get('name') ?? '';
  if (name !== 'thunder' || !chainInMode(name)) {
    return <NotInMode />;
  }
  return params.get('page') === 'activity' ? <ActivityView chain="thunder" /> : <PublicThunderHome />;
}
