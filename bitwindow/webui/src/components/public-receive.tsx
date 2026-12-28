'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowDownIcon, GearIcon } from '@/components/icons';
import { walletErrorText } from '@/components/onboarding';
import { PublicHome } from '@/components/public-home';
import { paymentRequest, type RequestFields } from '@/lib/bip21';
import { usePhone } from '@/lib/phone';
import {
  CopyNotice,
  ModernButton,
  ModernCardError,
  ModernChoiceRow,
  ModernFieldRow,
  ModernPanel,
  ModernQr,
  ModernRow,
  useCopy,
} from '@/lib/public-modern';
import { useNetwork } from '@/lib/queries';
import type { ChainId } from '@/lib/wallet';
import { useReceiveAddress } from '@/lib/wallet-hooks';

function lineIcon(d: string) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={12}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const penIcon = () => lineIcon('M92.7 216H48v-44.7l120-120 44.7 44.7Z M136 84l36 36');
const coinsIcon = () =>
  lineIcon('M40 96c0-22 40-40 88-40s88 18 88 40-40 40-88 40-88-18-88-40Z M40 96v64c0 22 40 40 88 40s88-18 88-40V96');
const messageIcon = () => lineIcon('M79.9 207.9A96 96 0 1 0 48.1 176.1L36 220Z');

/** The browser wallet keeps BIP84 keys only. */
const addressType = { name: 'Native SegWit', detail: 'bech32' };

type Step = 'home' | 'type' | 'request';

/** The Receive panel of chain: the address as a QR code, its type, a payment request and a new address. */
export function ReceivePanel({ chain, onClose }: { chain: ChainId; onClose: () => void }) {
  const phone = usePhone();
  const { ticker } = useNetwork();
  const address = useReceiveAddress(chain);
  const { notice, copy } = useCopy();
  const [step, setStep] = useState<Step>('home');
  const [fields, setFields] = useState<RequestFields>({ amount: '', label: '', message: '' });
  const shown = address.data ?? '';
  const request = paymentRequest(shown, fields, ticker.symbol);
  const addressError = address.error ? walletErrorText(address.error) : null;
  const empty = shown === '';
  const copyRequest = () =>
    copy(request.request === shown ? 'Address' : 'Payment request', request.request);
  const set = (key: keyof RequestFields) => (value: string) => setFields({ ...fields, [key]: value });

  if (step === 'type') {
    return (
      <ModernPanel
        title="Address Type"
        onBack={() => setStep('home')}
        onClose={onClose}
        footer={<ModernButton label="Done" onClick={() => setStep('home')} />}
      >
        <ModernChoiceRow
          icon={<ArrowDownIcon size={18} />}
          title={addressType.name}
          subtitle={addressType.detail}
          selected
          onClick={() => setStep('home')}
        />
        {addressError && <ModernCardError error={addressError} />}
      </ModernPanel>
    );
  }

  if (step === 'request') {
    return (
      <ModernPanel
        title="Payment Request"
        onBack={() => setStep('home')}
        onClose={onClose}
        footer={<ModernButton label="Copy" disabled={request.request === shown} onClick={copyRequest} />}
      >
        <ModernFieldRow
          icon={coinsIcon()}
          label={`Amount, ${ticker.symbol}`}
          hint="Optional"
          inputMode="decimal"
          value={fields.amount}
          onChange={set('amount')}
          error={request.amountError}
        />
        <ModernFieldRow icon={penIcon()} label="Label" hint="Optional" value={fields.label} onChange={set('label')} />
        <ModernFieldRow
          icon={messageIcon()}
          label="Message"
          hint="Optional"
          value={fields.message}
          onChange={set('message')}
          error={request.requestError}
        />
        {request.request !== shown && (
          <>
            <ModernQr data={request.request} address={shown} onCopy={() => copy('Address', shown)} />
            <p className="text-center text-[14px] break-all text-ink-2">{request.request}</p>
          </>
        )}
        <CopyNotice notice={notice} />
      </ModernPanel>
    );
  }

  return (
    <ModernPanel
      title="Receive"
      header={!phone}
      onClose={onClose}
      footer={
        <>
          {!empty && addressError && <ModernCardError error={addressError} />}
          {empty ? (
            <ModernButton label="Generate New Address" onClick={() => void address.next()} />
          ) : (
            <>
              <ModernButton label="Copy" onClick={copyRequest} />
              <ModernButton label="New Address" secondary onClick={() => void address.next()} />
            </>
          )}
        </>
      }
    >
      <ModernQr
        data={empty ? null : request.request}
        address={shown}
        error={addressError}
        onCopy={() => copy('Address', shown)}
      />
      <ModernRow
        icon={<GearIcon size={18} />}
        title="Address Type"
        subtitle={addressType.name}
        onClick={() => setStep('type')}
      />
      <ModernRow
        icon={penIcon()}
        title="Payment Request"
        subtitle="Amount, label and message"
        onClick={empty ? undefined : () => setStep('request')}
      />
      <CopyNotice notice={notice} />
    </ModernPanel>
  );
}

/** The Receive page of L1 in public mode: Home with the Receive panel beside it. */
export function PublicReceive() {
  const router = useRouter();
  const close = () => router.push('/');
  return <PublicHome panel={<ReceivePanel chain="l1" onClose={close} />} onClosePanel={close} />;
}
