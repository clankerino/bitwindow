'use client';

import type { ReactNode } from 'react';
import { CaretLeftIcon, CaretRightIcon } from '@/components/icons';
import { InlineError } from '@/components/ui';

/**
 * One step of a setup: a 480 px card in the middle of the page, or the whole screen of a phone. The buttons stay at
 * the foot. The step is a form, so Enter runs onSubmit.
 */
export function ModernStep({
  title,
  text,
  onBack,
  actions,
  locked = false,
  error,
  buttons,
  onSubmit,
  children,
}: {
  title: string;
  text?: string;
  onBack?: () => void;
  /** Round buttons at the right of the back button. */
  actions?: ReactNode;
  /** Blocks the back button and the content while a call runs. */
  locked?: boolean;
  error?: string | null;
  buttons?: ReactNode;
  onSubmit?: () => void;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh bg-surface sm:items-center sm:justify-center sm:bg-canvas sm:p-4">
      <form
        className="flex w-full flex-col sm:w-[480px] sm:rounded-panel sm:bg-surface"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
      >
        {onBack || actions ? (
          <div className="flex items-center gap-2 px-5 pt-[max(8px,env(safe-area-inset-top))] sm:px-6 sm:pt-6">
            {onBack && (
              <StepRoundButton label="Back" disabled={locked} onClick={onBack}>
                <CaretLeftIcon size={18} />
              </StepRoundButton>
            )}
            <span className="flex-1" />
            {actions}
          </div>
        ) : (
          <div className="h-4 sm:h-4" />
        )}
        <div className="flex flex-1 flex-col px-5 pt-2 sm:flex-none sm:px-6">
          <h1 className="text-[28px] leading-[1.25] font-normal">{title}</h1>
          {text && <p className="mt-2 text-[14px] text-ink-2">{text}</p>}
          <fieldset disabled={locked} className="mt-4 flex min-w-0 flex-col">
            {children}
          </fieldset>
        </div>
        {(buttons || error) && (
          <div className="flex flex-col gap-2 px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
            {error && <InlineError>{error}</InlineError>}
            {buttons}
          </div>
        )}
        {!buttons && !error && <div className="h-5 sm:h-6" />}
      </form>
    </main>
  );
}

/** A round 44 px button of the top row of a step. */
export function StepRoundButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas text-ink disabled:text-ink-2"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** A 14 px status line under a list of words. */
export function StepStatus({ text, tone }: { text: string; tone: 'muted' | 'success' | 'error' }) {
  const color = tone === 'error' ? 'text-negative' : tone === 'success' ? 'text-positive' : 'text-ink-2';
  return <p className={`text-[14px] ${color}`}>{text}</p>;
}

/** A large button at the foot of a step. */
export function StepButton({
  children,
  secondary,
  busy,
  disabled,
  type = 'button',
  onClick,
}: {
  children: ReactNode;
  secondary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={
        secondary
          ? 'h-[52px] rounded-full bg-canvas px-5 text-[16px] font-semibold text-ink disabled:text-ink-2'
          : 'h-[52px] rounded-full bg-ink px-5 text-[16px] font-semibold text-surface disabled:bg-sunken disabled:text-ink-2'
      }
      onClick={onClick}
    >
      {busy ? 'Wait' : children}
    </button>
  );
}

/** A list row: an icon in a circle, a title, a grey second line and a chevron. */
export function StepRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!onClick}
      className="flex items-center gap-3 rounded-[12px] py-2.5 text-left disabled:opacity-50"
      onClick={onClick}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas text-ink">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px]">{title}</span>
        {subtitle && <span className="text-[14px] text-ink-2">{subtitle}</span>}
      </span>
      <CaretRightIcon size={14} className="shrink-0 text-ink-2" />
    </button>
  );
}
