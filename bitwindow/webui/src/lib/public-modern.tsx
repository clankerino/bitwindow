'use client';

import Link from 'next/link';
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CaretLeftIcon, CaretRightIcon, CheckIcon, ClockIcon, CloseIcon } from '@/components/icons';
import { QrCode } from '@/components/receive';
import { copyText, cx } from '@/components/ui';
import { usePhone } from '@/lib/phone';

const wideQuery = '(min-width: 1100px)';

function subscribeWide(change: () => void): () => void {
  const list = window.matchMedia(wideQuery);
  list.addEventListener('change', change);
  return () => list.removeEventListener('change', change);
}

/** True when the page has room for a side column: a window of 1100 px beside the side nav. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(wideQuery).matches,
    () => false,
  );
}

export function ModernCard({
  title,
  trailing,
  label,
  className,
  children,
}: {
  title?: string;
  trailing?: ReactNode;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label ?? title} className={cx('flex flex-col rounded-panel bg-surface p-5', className)}>
      {title && (
        <div className="mb-2 flex items-center gap-3">
          <h2 className="flex-1 text-[18px] font-semibold">{title}</h2>
          {trailing}
        </div>
      )}
      {children}
    </section>
  );
}

/** A heading with links at the right. */
export function ModernSectionHead({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5">
      <h2 className="text-[22px] font-semibold">{title}</h2>
      {actions && <div className="flex gap-5">{actions}</div>}
    </div>
  );
}

export function ModernLink({ label, href, onClick }: { label: string; href?: string; onClick?: () => void }) {
  const className = 'rounded-control py-1.5 text-[14px] font-semibold';
  return href ? (
    <Link href={href} className={className}>
      {label}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {label}
    </button>
  );
}

export function ModernGroupTitle({ text }: { text: string }) {
  return <h3 className="pt-5 pb-1 text-[18px] font-semibold">{text}</h3>;
}

/** The grey line of a card with no rows. */
export function ModernEmpty({ text }: { text: string }) {
  return <p className="py-6 text-center text-[16px] text-ink-2">{text}</p>;
}

export function ModernCardError({ error }: { error: string }) {
  return (
    <p role="alert" className="pt-2 text-[14px] break-words text-negative">
      {error}
    </p>
  );
}

/** The icon of a row in a circle. accent fills it with the accent colour, for a row that waits. */
export function ModernIconCircle({ icon, accent = false }: { icon: ReactNode; accent?: boolean }) {
  return (
    <span
      className={cx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        accent ? 'bg-accent text-white' : 'bg-canvas text-ink',
      )}
    >
      {icon}
    </span>
  );
}

/** The end of a row: a value over a grey line. */
export function ModernAmount({ value, detail }: { value: string; detail: string }) {
  return (
    <span className="flex shrink-0 flex-col items-end text-right">
      <span className="text-[16px] whitespace-nowrap">{value}</span>
      {detail && <span className="text-[14px] text-ink-2">{detail}</span>}
    </span>
  );
}

/** A list row: an icon in a circle, a title, an optional second line, and a chevron or trailing. */
export function ModernRow({
  icon,
  accent,
  title,
  subtitle,
  trailing,
  href,
  onClick,
  label,
}: {
  icon?: ReactNode;
  accent?: boolean;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  label?: string;
}) {
  const body = (
    <>
      {icon && <ModernIconCircle icon={icon} accent={accent} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[16px] break-words">{title}</span>
        {subtitle && <span className="line-clamp-2 text-[14px] text-ink-2">{subtitle}</span>}
      </span>
      {trailing ?? <CaretRightIcon size={14} className="shrink-0 text-ink-2" />}
    </>
  );
  const className = cx(
    'flex w-full items-center gap-3 rounded-card py-2.5 text-left',
    !href && !onClick && 'opacity-45',
  );
  if (href) {
    return (
      <Link href={href} aria-label={label} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} className={className} disabled={!onClick} onClick={onClick}>
      {body}
    </button>
  );
}

/** A row with a check at the right when selected. */
export function ModernChoiceRow({
  icon,
  title,
  subtitle,
  selected,
  onClick,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div aria-selected={selected} role="option" tabIndex={-1}>
      <ModernRow
        icon={icon}
        title={title}
        subtitle={subtitle}
        onClick={onClick}
        trailing={<span className="flex h-4 w-4 shrink-0">{selected && <CheckIcon size={16} />}</span>}
      />
    </div>
  );
}

/** A grey label with a value at the right. A click copies or opens the value when onClick is set. */
export function ModernValueRow({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="max-w-[60%] text-[14px] text-ink-2">{label}</span>
      <span className="min-w-0 flex-1 text-right text-[14px] break-words">{value}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="flex w-full items-start gap-4 rounded-control py-2 text-left" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="flex items-start gap-4 py-2">{body}</div>
  );
}

/** A round button with an icon. onCard fills it with the page colour. */
export function ModernRoundButton({
  label,
  icon,
  onClick,
  onCard = false,
  pressed,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  onCard?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink',
        onCard ? 'bg-canvas' : 'bg-surface',
      )}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

export function ModernButton({
  label,
  onClick,
  secondary = false,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cx(
        'flex h-[52px] w-full items-center justify-center rounded-full px-5 text-[16px] font-semibold',
        disabled ? 'bg-sunken text-ink-2' : secondary ? 'bg-canvas text-ink' : 'bg-ink text-surface',
      )}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

/** An address in groups of four characters, in turn ink and grey. */
export function ModernAddress({ address, center = false }: { address: string; center?: boolean }) {
  const chunks: string[] = [];
  for (let i = 0; i < address.length; i += 4) {
    chunks.push(address.slice(i, i + 4));
  }
  return (
    <span className={cx('flex flex-wrap gap-x-1 text-[16px] leading-[1.5]', center && 'justify-center')}>
      <span className="sr-only">{address}</span>
      {chunks.map((chunk, i) => (
        <span key={`${i}-${chunk}`} aria-hidden="true" className={i % 2 === 0 ? 'text-ink' : 'text-ink-2'}>
          {chunk}
        </span>
      ))}
    </span>
  );
}

/** An address as a QR code over its text. A click on the text copies it. */
export function ModernQr({
  data,
  address,
  error,
  onCopy,
}: {
  data: string | null;
  address: string | null;
  error?: string | null;
  onCopy?: () => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className="h-1" />
      {data !== null ? (
        <div className="rounded-card bg-white p-3 text-black">
          <QrCode text={data} size={190} />
        </div>
      ) : (
        <div className="flex h-[214px] w-[214px] items-center justify-center text-center">
          {error ? (
            <span className="text-[14px] text-negative">{error}</span>
          ) : (
            <span className="text-[14px] text-ink-2">…</span>
          )}
        </div>
      )}
      <div className="h-4" />
      {data !== null && address !== null && (
        <>
          <button type="button" aria-label="Copy address" className="max-w-full" onClick={onCopy}>
            <ModernAddress address={address} center />
          </button>
          <div className="h-4" />
        </>
      )}
    </div>
  );
}

/** Copies a value, and shows "<what> copied to clipboard" for two seconds, or the error. */
export function useCopy(): { notice: string | null; copy: (what: string, text: string) => void } {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback((what: string, text: string) => {
    void copyText(text).then(
      () => setNotice(`${what} copied to clipboard`),
      (err: unknown) => setNotice(err instanceof Error ? err.message : String(err)),
    );
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 2000);
  }, []);
  return { notice, copy };
}

export function CopyNotice({ notice }: { notice: string | null }) {
  if (!notice) {
    return null;
  }
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] text-surface shadow-[0_6px_24px_rgba(0,0,0,0.1)]"
    >
      {notice}
    </div>
  );
}

/** A side panel: a close button, a title, the children, and a footer that stays under them. */
export function ModernPanel({
  title,
  onClose,
  footer,
  header = true,
  label,
  onBack,
  children,
}: {
  title: string;
  label?: string;
  /** Shows a back button in place of the close button. */
  onBack?: () => void;
  onClose: () => void;
  footer?: ReactNode;
  header?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-label={label ?? title} className="flex flex-col rounded-panel bg-surface">
      {header ? (
        <div className="flex items-center px-5 py-4">
          {onBack ? (
            <ModernRoundButton label="Back" icon={<CaretLeftIcon size={16} />} onCard onClick={onBack} />
          ) : (
            <ModernRoundButton label="Close" icon={<CloseIcon size={16} />} onCard onClick={onClose} />
          )}
          <h2 className="flex-1 px-3 text-center text-[18px] font-semibold">{title}</h2>
          <span className="w-11" />
        </div>
      ) : (
        <div className="h-5" />
      )}
      <div className="flex flex-col px-5 pb-5">{children}</div>
      {footer && <div className="flex flex-col gap-2 px-5 pb-5">{footer}</div>}
    </section>
  );
}

/**
 * The page and its right column. A panel takes the place of the side column where there is room, shows over the
 * page at the right where there is not, and takes the place of the page on a phone.
 */
export function ModernColumns({
  main,
  side,
  panel,
  onClosePanel,
}: {
  main: ReactNode;
  side?: ReactNode;
  panel?: ReactNode;
  onClosePanel?: () => void;
}) {
  const wide = useWide();
  const phone = usePhone();
  if (phone) {
    return <div className="flex flex-col gap-4">{panel ?? main}</div>;
  }
  if (wide) {
    const column = panel ?? side;
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_clamp(384px,calc((100%-16px)/3),480px)] items-start gap-4">
        <div className="flex min-w-0 flex-col gap-4">{main}</div>
        <div className="flex flex-col gap-4">{column}</div>
      </div>
    );
  }
  return (
    <div className="relative flex min-h-full flex-col gap-4">
      {main}
      {panel && (
        <>
          <button
            type="button"
            aria-label="Close panel"
            tabIndex={-1}
            className="absolute inset-0 cursor-default"
            onClick={onClosePanel}
          />
          <div className="absolute top-0 right-0 w-[384px] max-w-full rounded-panel shadow-[0_8px_32px_rgba(0,0,0,0.2)]">
            {panel}
          </div>
        </>
      )}
    </div>
  );
}

export type StepState = 'done' | 'current' | 'next' | 'failed';

/** The steps of a receipt, as circles that a line joins. */
export function ReceiptHistory({ steps }: { steps: { title: string; detail: string; state: StepState }[] }) {
  return (
    <ol className="flex flex-col">
      {steps.map((step, i) => (
        <li key={step.title} className="flex gap-3.5">
          <div className="flex flex-col items-center">
            <span
              className={cx(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                step.state === 'current' ? 'bg-accent text-white' : 'bg-canvas text-ink',
              )}
            >
              {step.state === 'done' && <CheckIcon size={14} />}
              {step.state === 'current' && <ClockIcon size={14} />}
              {step.state === 'failed' && <CloseIcon size={14} />}
            </span>
            {i < steps.length - 1 && <span className="min-h-4 w-0.5 flex-1 bg-line" />}
          </div>
          <div className={cx('flex flex-col pt-1', i < steps.length - 1 && 'pb-5')}>
            <span className={cx('text-[16px]', step.state === 'next' && 'text-ink-2')}>{step.title}</span>
            {step.detail && <span className="text-[14px] text-ink-2">{step.detail}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A row with a field: an icon in a circle, a label, the field, and a Paste or clear button at the end. */
export function ModernFieldRow({
  icon,
  label,
  hint,
  value,
  onChange,
  error,
  inputMode,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  inputMode?: 'decimal' | 'text';
}) {
  const [pasteError, setPasteError] = useState<string | null>(null);
  const paste = () => {
    if (!navigator.clipboard) {
      setPasteError('The browser gives no clipboard here');
      return;
    }
    navigator.clipboard.readText().then(
      (text) => {
        setPasteError(null);
        onChange(text.trim());
      },
      (err: unknown) => setPasteError(`Could not paste: ${err instanceof Error ? err.message : String(err)}`),
    );
  };
  const under = error ?? pasteError;
  return (
    <div className="flex items-center gap-3 py-2.5">
      <ModernIconCircle icon={icon} />
      <label className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px]">{label}</span>
        <input
          className="bg-transparent text-[14px] leading-[1.35] text-ink outline-none placeholder:text-ink-2"
          placeholder={hint}
          inputMode={inputMode}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {under && <span className="text-[13px] text-negative">{under}</span>}
      </label>
      {value === '' ? (
        <ModernLink label="Paste" onClick={paste} />
      ) : (
        <button
          type="button"
          aria-label={`Clear ${label}`}
          className="flex h-8 w-8 items-center justify-center rounded-full text-ink-2"
          onClick={() => onChange('')}
        >
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  );
}
