'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useId, useState } from 'react';
import {
  ArrowsLeftRightIcon,
  ArrowUpIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  DotsIcon,
} from '@/components/icons';
import { errorText } from '@/components/l1-overview';
import { copyText, cx, Menu } from '@/components/ui';
import { AddressService } from '@/gen/orchestrator/v1/address_pb';
import {
  type AmountUnit,
  addressChunks,
  amountText,
  balanceAfterSats,
  feeChoiceLabel,
  feeRateLabel,
  feeTargetLabel,
  formatAmount,
  parseAmount,
  plainError,
  sendFeeTargets,
  shortKeep,
  unitSymbol,
} from '@/lib/public-send';
import { useNetwork } from '@/lib/queries';
import { useClient } from '@/lib/rpc';
import type { Ticker } from '@/lib/ticker';
import { useRefreshWallet, useWallet, useWalletBalance } from '@/lib/wallet-hooks';

export function PanelRoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas text-ink"
    >
      {children}
    </button>
  );
}

/**
 * A panel of a flow: a round close or back button, the title, the rows and a footer under them. home hides the header
 * on a phone, where the back bar of the page holds the title.
 */
export function Panel({
  title,
  onClose,
  onBack,
  menu,
  footer,
  home = false,
  children,
}: {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  menu?: { label: string; onSelect: () => void }[];
  footer?: ReactNode;
  home?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title || undefined}
      className="mx-auto flex w-full flex-col rounded-panel bg-surface sm:max-w-[384px]"
    >
      <div className={cx('items-center gap-3 px-5 py-4', home ? 'hidden sm:flex' : 'flex')}>
        {onBack ? (
          <PanelRoundButton label="Back" onClick={onBack}>
            <CaretLeftIcon size={16} />
          </PanelRoundButton>
        ) : (
          <PanelRoundButton label="Close" onClick={onClose}>
            <CloseIcon size={16} />
          </PanelRoundButton>
        )}
        <h2 className="min-w-0 flex-1 text-center text-[18px] font-semibold">{title}</h2>
        {menu ? (
          <Menu
            items={menu}
            trigger={(toggle) => (
              <PanelRoundButton label="More actions" onClick={toggle}>
                <DotsIcon size={16} />
              </PanelRoundButton>
            )}
          />
        ) : (
          <span className="w-11 shrink-0" />
        )}
      </div>
      <div className={cx('flex flex-col px-5 pb-5', home && 'pt-4 sm:pt-0')}>{children}</div>
      {footer && <div className="flex flex-col px-5 pb-5">{footer}</div>}
    </section>
  );
}

export function IconCircle({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas text-ink">{children}</span>
  );
}

export function PanelRow({
  icon,
  title,
  subtitle,
  negative = false,
  trailing,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  negative?: boolean;
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-center gap-3 rounded-card py-2.5 text-left disabled:opacity-45"
    >
      <IconCircle>{icon}</IconCircle>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cx('truncate text-[16px]', negative && 'text-negative')}>{title}</span>
        {subtitle && <span className="truncate text-[14px] text-ink-2">{subtitle}</span>}
      </span>
      {trailing ?? (onClick && <CaretRightIcon size={14} className="shrink-0 text-ink-2" />)}
    </button>
  );
}

export function ChoiceRow({
  icon,
  title,
  subtitle,
  selected,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div aria-selected={selected} role="option" tabIndex={-1}>
      <PanelRow
        icon={icon}
        title={title}
        subtitle={subtitle}
        onClick={onClick}
        trailing={<span className="flex h-4 w-4 shrink-0">{selected && <CheckIcon size={16} />}</span>}
      />
    </div>
  );
}

export function PanelLink({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="py-1.5 text-[14px] font-semibold disabled:opacity-45">
      {label}
    </button>
  );
}

async function pasteText(): Promise<string> {
  return (await navigator.clipboard.readText()).trim();
}

/** A row that holds a text field: an icon, a label, the field, and Paste or a clear button at the end. */
export function FieldRow({
  icon,
  label,
  hint,
  value,
  onChange,
  onFocus,
  onBlur,
  autoFocus,
  detail,
  error,
  trailing,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  detail?: string | null;
  error?: string | null;
  trailing?: ReactNode;
}) {
  const id = useId();
  const under = error ? plainError(error) : detail;
  return (
    <div className="flex items-center gap-3 py-2.5">
      <IconCircle>{icon}</IconCircle>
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
          // biome-ignore lint/a11y/noAutofocus: the field opens on a tap of its row
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-2"
        />
        {under && <span className={cx('text-[13px]', error ? 'text-negative' : 'text-ink-2')}>{under}</span>}
      </div>
      {trailing ??
        (value === '' ? (
          <PanelLink label="Paste" onClick={() => void pasteText().then(onChange, () => {})} />
        ) : (
          <button type="button" aria-label="Clear" onClick={() => onChange('')} className="p-2 text-ink-2">
            <CloseIcon size={14} />
          </button>
        ))}
    </div>
  );
}

/** A grey label and a value on one line. A tap opens a menu where onClick is set. */
export function SumRow({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="text-[16px] text-ink-2">{label}</span>
      <span className="min-w-0 flex-1 text-right text-[16px]">{value}</span>
      {onClick && <CaretDownIcon size={12} className="shrink-0 text-ink-2" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-4 py-2 text-left">
      {body}
    </button>
  ) : (
    <div className="flex items-center gap-4 py-2">{body}</div>
  );
}

/** A grey label with a value. A tap on the value opens its field. */
export function EditRow({
  label,
  value,
  shown,
  onChange,
}: {
  label: string;
  value: string;
  shown: string | null;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex items-center gap-4 py-2">
      <label htmlFor={id} className="text-[16px] text-ink-2">
        {label}
      </label>
      {shown !== null && !editing ? (
        <button type="button" onClick={() => setEditing(true)} className="min-w-0 flex-1 text-right text-[16px]">
          {shown}
        </button>
      ) : (
        <input
          id={id}
          value={value}
          placeholder="0"
          inputMode="decimal"
          // biome-ignore lint/a11y/noAutofocus: the field opens on a tap of its value
          autoFocus={editing}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          className="min-w-0 flex-1 bg-transparent text-right text-[16px] outline-none placeholder:text-ink-2"
        />
      )}
    </div>
  );
}

export function FormError({ text }: { text: string }) {
  return <p className="mb-3 text-center text-[14px] text-negative">{plainError(text)}</p>;
}

export function PanelButton({
  label,
  onClick,
  secondary = false,
  busy = false,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  secondary?: boolean;
  busy?: boolean;
  disabled?: boolean;
}) {
  const dim = disabled && !busy;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={dim || busy}
      aria-busy={busy || undefined}
      className={cx(
        'flex h-[52px] w-full items-center justify-center rounded-full px-5 text-[16px] font-semibold',
        dim ? 'bg-sunken text-ink-2' : secondary ? 'bg-canvas text-ink' : 'bg-ink text-surface',
      )}
    >
      {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : label}
    </button>
  );
}

export function ValueRow({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="max-w-[60%] text-[14px] text-ink-2">{label}</span>
      <span className="min-w-0 flex-1 text-right text-[14px] break-all">{value}</span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-4 py-2 text-left">
      {body}
    </button>
  ) : (
    <div className="flex items-start gap-4 py-2">{body}</div>
  );
}

/** An address in groups of four characters, in turn ink and grey. */
export function GroupedAddress({ address }: { address: string }) {
  return (
    <p className="flex flex-wrap gap-x-1 text-[16px] leading-normal">
      <span className="sr-only">{address}</span>
      {addressChunks(address).map((chunk, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the chunks of one address keep their order
        <span key={i} aria-hidden="true" className={i % 2 === 0 ? 'text-ink' : 'text-ink-2'}>
          {chunk}
        </span>
      ))}
    </p>
  );
}

/** The end of a flow that did its work: a green check, what happened, and rows with the details. */
export function DoneBlock({ title, address, children }: { title: string; address?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col pt-4">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-positive text-white">
        <CheckIcon size={24} />
      </span>
      <h3 className="mt-5 text-[28px] leading-[1.25] font-normal">{title}</h3>
      {address && (
        <div className="mt-2">
          <GroupedAddress address={address} />
        </div>
      )}
      <div className="mt-4 flex flex-col">{children}</div>
    </div>
  );
}

/** The amount of a flow in 40 px, a switch to the other unit, and Max. */
export function AmountField({
  text,
  unit,
  ticker,
  onText,
  onUnit,
  onMax,
}: {
  text: string;
  unit: AmountUnit;
  ticker: Ticker;
  onText: (text: string) => void;
  onUnit: (unit: AmountUnit, text: string) => void;
  onMax?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const sats = parseAmount(text, unit);
  const other: AmountUnit = unit === 'coin' ? 'sub' : 'coin';
  return (
    <div className="flex flex-col items-center pt-3 pb-5">
      {sats !== null && !editing ? (
        <button type="button" onClick={() => setEditing(true)} className="text-[40px] leading-[1.25] font-semibold">
          {formatAmount(sats, unit, ticker)}
        </button>
      ) : (
        <div className="flex items-center gap-2.5 text-[40px] leading-[1.25] font-semibold">
          <input
            aria-label="Amount"
            value={text}
            placeholder="0"
            inputMode="decimal"
            size={Math.max(text.length, 1)}
            // biome-ignore lint/a11y/noAutofocus: the field opens on a tap of the amount
            autoFocus={editing}
            onChange={(e) => onText(e.target.value)}
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            className="min-w-[1ch] bg-transparent text-center outline-none placeholder:text-disabled"
          />
          <span>{unitSymbol(unit, ticker)}</span>
        </div>
      )}
      <div className="mt-1 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => onUnit(other, sats === null ? '' : amountText(sats, other))}
          className="flex items-center gap-1.5 text-[16px] text-ink-2"
        >
          {formatAmount(sats ?? 0n, other, ticker)}
          <ArrowsLeftRightIcon size={12} className="rotate-90" />
        </button>
        {onMax && <PanelLink label="Max" onClick={onMax} />}
      </div>
    </div>
  );
}

function useFeeEstimates() {
  const address = useClient(AddressService);
  return useQuery({
    queryKey: ['public', 'fee-estimates', sendFeeTargets],
    queryFn: async () => {
      const { estimates } = await address.getFeeEstimates({ targetBlocks: [...sendFeeTargets] });
      return new Map(estimates.map((e) => [e.targetBlocks, e.satPerVbyte]));
    },
    staleTime: 60_000,
  });
}

type Sent = { txid: string; sats: bigint; to: string };

/** Send of L1 coins, as the Send panel of BitWindow: amount, recipient, fee, balance after. */
export function PublicSend() {
  const router = useRouter();
  const { ticker } = useNetwork();
  const wallet = useWallet();
  const balance = useWalletBalance('l1');
  const refresh = useRefreshWallet();
  const estimates = useFeeEstimates();
  const [text, setText] = useState('');
  const [unit, setUnit] = useState<AmountUnit>('coin');
  const [to, setTo] = useState('');
  const [toFocused, setToFocused] = useState(false);
  const [target, setTarget] = useState<number>(1);
  const [panel, setPanel] = useState<'home' | 'recipient' | 'fee'>('home');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const close = () => router.push('/');
  const sats = parseAmount(text, unit);
  const address = to.trim();
  const rate = estimates.data?.get(target);
  const total = balance.data ? balance.data.confirmedSats + balance.data.pendingSats : undefined;
  const preview = useQuery({
    queryKey: ['public', 'send-preview', address, sats?.toString(), rate],
    queryFn: () => (wallet as NonNullable<typeof wallet>).previewSend('l1', address, sats as bigint, rate),
    enabled: wallet !== null && address !== '' && sats !== null && sats > 0n && !estimates.isPending,
    retry: false,
  });
  const fee = preview.data?.feeSats;
  const after = balanceAfterSats(total, preview.data?.totalSats);
  const shownError = sendError ?? (preview.error ? errorText(preview.error) : null);

  const clearAll = () => {
    setText('');
    setTo('');
    setTarget(1);
    setSendError(null);
  };

  const send = async () => {
    if (!wallet || sats === null) {
      return;
    }
    setBusy(true);
    setSendError(null);
    try {
      const txid = await wallet.send('l1', address, sats, rate);
      setSent({ txid, sats, to: address });
      await refresh();
    } catch (err) {
      setSendError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Panel title="" home onClose={close} footer={<PanelButton label="Done" onClick={close} />}>
        <DoneBlock title={`Sent ${formatAmount(sent.sats, unit, ticker)} to`} address={sent.to}>
          <ValueRow label="TXID" value={shortKeep(sent.txid, 4)} onClick={() => void copyText(sent.txid)} />
        </DoneBlock>
      </Panel>
    );
  }

  const addressField = (autoFocus: boolean) => (
    <FieldRow
      icon={<ArrowUpIcon size={18} />}
      label="To"
      hint="Address or payment request"
      value={to}
      onChange={(value) => {
        setTo(value);
        setSendError(null);
      }}
      onFocus={() => setToFocused(true)}
      onBlur={() => setToFocused(false)}
      autoFocus={autoFocus}
    />
  );

  if (panel === 'recipient') {
    return (
      <Panel
        title="Recipient"
        onClose={close}
        onBack={() => setPanel('home')}
        footer={<PanelButton label="Done" onClick={() => setPanel('home')} />}
      >
        {addressField(true)}
      </Panel>
    );
  }

  if (panel === 'fee') {
    return (
      <Panel
        title="Fee"
        onClose={close}
        onBack={() => setPanel('home')}
        footer={
          <>
            {estimates.error && <FormError text={`Could not estimate the fee: ${errorText(estimates.error)}`} />}
            <PanelButton label="Done" onClick={() => setPanel('home')} />
          </>
        }
      >
        <div role="listbox" aria-label="Fee">
          {sendFeeTargets.map((t) => {
            const r = estimates.data?.get(t);
            return (
              <ChoiceRow
                key={t}
                icon={<ClockIcon size={18} />}
                title={feeTargetLabel(t)}
                subtitle={t === target && r !== undefined ? feeRateLabel(r, ticker) : undefined}
                selected={t === target}
                onClick={() => setTarget(t)}
              />
            );
          })}
        </div>
      </Panel>
    );
  }

  return (
    <Panel
      title="Send"
      home
      onClose={close}
      menu={[{ label: 'Clear All', onSelect: clearAll }]}
      footer={
        <>
          <SumRow label="Balance After" value={after === null ? '—' : formatAmount(after, unit, ticker)} />
          <div className="h-3" />
          {shownError && <FormError text={shownError} />}
          <PanelButton label="Send" busy={busy} disabled={!preview.data} onClick={() => void send()} />
        </>
      }
    >
      <AmountField
        text={text}
        unit={unit}
        ticker={ticker}
        onText={(value) => {
          setText(value);
          setSendError(null);
        }}
        onUnit={(next, value) => {
          setUnit(next);
          setText(value);
        }}
      />
      {address === '' || toFocused ? (
        addressField(false)
      ) : (
        <PanelRow
          icon={<ArrowUpIcon size={18} />}
          title="To"
          subtitle={shortKeep(address, 10)}
          onClick={() => setPanel('recipient')}
        />
      )}
      <PanelRow
        icon={<ClockIcon size={18} />}
        title="Fee"
        subtitle={fee === undefined ? feeChoiceLabel(target, rate, ticker) : formatAmount(fee, unit, ticker)}
        onClick={() => setPanel('fee')}
      />
    </Panel>
  );
}
