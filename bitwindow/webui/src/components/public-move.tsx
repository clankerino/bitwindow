'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { ChainIcon } from '@/components/chain-icon';
import { ArrowDownIcon, ArrowsLeftRightIcon, CaretRightIcon, CheckIcon, StackIcon } from '@/components/icons';
import { errorText } from '@/components/l1-overview';
import {
  AmountField,
  DoneBlock,
  EditRow,
  FieldRow,
  FormError,
  Panel,
  PanelButton,
  PanelLink,
  SumRow,
  ValueRow,
} from '@/components/public-send';
import { copyText, cx, Menu } from '@/components/ui';
import { AddressService } from '@/gen/orchestrator/v1/address_pb';
import { coinInputText, formatCoin, parseCoin } from '@/lib/format';
import { walletNetworkName } from '@/lib/mode';
import {
  type AmountUnit,
  amountText,
  defaultPayoutFeeSats,
  depositFeeTargetLabel,
  depositFeeTargets,
  depositTxVBytes,
  feeSatsForRate,
  formatAmount,
  maxDepositSats,
  maxWithdrawSats,
  minimumFeeRate,
  parseAmount,
  shortKeep,
  withdrawalDuration,
  withdrawalVoteThreshold,
} from '@/lib/public-send';
import { useNetwork } from '@/lib/queries';
import { useClient } from '@/lib/rpc';
import { sideFeeSats } from '@/lib/sidechains';
import { useReceiveAddress, useRefreshWallet, useWallet, useWalletBalance } from '@/lib/wallet-hooks';

const thunder = { name: 'Thunder', binary: 'thunder', slot: 9 } as const;

type Moved = { txid: string; sats: bigint; to: string; arrives: string };

function useDepositRate(target: number) {
  const address = useClient(AddressService);
  return useQuery({
    queryKey: ['public', 'deposit-rate', target],
    queryFn: async () => {
      const { estimates } = await address.getFeeEstimates({ targetBlocks: [target] });
      return estimates.find((e) => e.targetBlocks === target)?.satPerVbyte ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });
}

/** One end of a move: a chain and its balance. */
function MoveBox({
  icon,
  title,
  subtitle,
  menu,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  menu?: { label: string; onSelect: () => void }[];
}) {
  const body = (onClick?: () => void) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-center gap-3 rounded-2xl bg-canvas p-3 text-left"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px]">{title}</span>
        <span className="text-[14px] text-ink-2">{subtitle}</span>
      </span>
      {menu && <CaretRightIcon size={14} className="shrink-0 text-ink-2" />}
    </button>
  );
  return menu ? <Menu items={menu} className="w-full" trigger={(toggle) => body(toggle)} /> : body();
}

/** One way to withdraw. The selected one has a grey fill and a check. */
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
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        'flex flex-1 flex-col gap-0.5 rounded-2xl border px-3 py-3.5 text-left disabled:opacity-45',
        selected ? 'border-canvas bg-canvas' : 'border-line',
      )}
    >
      <span className="flex items-center">
        <span className="flex-1 text-[16px] font-semibold">{title}</span>
        <span className="flex h-4 w-4">{selected && <CheckIcon size={16} />}</span>
      </span>
      <span className="text-[14px]">{time}</span>
      <span className="text-[14px] text-ink-2">{detail}</span>
    </button>
  );
}

/** Move of coins between L1 and Thunder, as the Move panel of BitWindow. A move goes into Thunder unless turned. */
export function PublicMove() {
  const router = useRouter();
  const { ticker } = useNetwork();
  const wallet = useWallet();
  const refresh = useRefreshWallet();
  const l1Balance = useWalletBalance('l1');
  const chainBalance = useWalletBalance('thunder');
  const [deposit, setDeposit] = useState(true);
  const [text, setText] = useState('');
  const [unit, setUnit] = useState<AmountUnit>('coin');
  const [target, setTarget] = useState<number>(1);
  const [depositFeeEdit, setDepositFeeEdit] = useState<string | null>(null);
  const [payoutFee, setPayoutFee] = useState(coinInputText(defaultPayoutFeeSats));
  const [typedAddress, setTypedAddress] = useState<string | null>(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);
  const rate = useDepositRate(target);
  const filled = useReceiveAddress(deposit ? 'thunder' : 'l1');
  const close = () => router.push('/');

  const total = (b: typeof l1Balance) => (b.data ? b.data.confirmedSats + b.data.pendingSats : undefined);
  const l1Sats = total(l1Balance);
  const chainSats = total(chainBalance);
  const sats = parseAmount(text, unit);
  const estimateFailed = rate.isError || rate.data === null;
  const depositFeeSats =
    depositFeeEdit !== null
      ? parseCoin(depositFeeEdit)
      : rate.isPending
        ? null
        : feeSatsForRate(rate.data ?? minimumFeeRate, depositTxVBytes);
  const mainchainFee = deposit ? depositFeeSats : parseCoin(payoutFee);
  const maxSats = deposit ? maxDepositSats(l1Sats, mainchainFee) : maxWithdrawSats(chainSats, sideFeeSats, mainchainFee);
  const overBalance = maxSats !== null && (sats ?? 0n) > maxSats;
  const blocker = overBalance && maxSats !== null ? `You can move ${formatAmount(maxSats, unit, ticker)} at most.` : null;
  const error = moveError ?? (filled.error ? errorText(filled.error) : null);
  const shownError = (overBalance ? blocker : null) ?? error ?? blocker;
  const address = (typedAddress ?? filled.data ?? '').trim();
  const addressFilledIn = typedAddress === null && filled.data !== undefined;
  const canMove = wallet !== null && !busy && blocker === null && (sats ?? 0n) > 0n && address !== '' && mainchainFee !== null;
  const slowTime = `In ${withdrawalDuration(withdrawalVoteThreshold(walletNetworkName))}`;
  const amount = (value: bigint | null | undefined) => (value === null || value === undefined ? '—' : formatAmount(value, unit, ticker));
  const note = deposit ? `${thunder.name} adds the coins after about 2 blocks.` : 'You cannot cancel a slow withdrawal.';

  const turn = () => {
    setDeposit(!deposit);
    setText('');
    setTypedAddress(null);
    setAddressOpen(false);
    setMoveError(null);
  };

  const move = async () => {
    if (!wallet || sats === null || mainchainFee === null) {
      return;
    }
    setBusy(true);
    setMoveError(null);
    try {
      const txid = deposit
        ? await wallet.depositToSidechain(thunder.slot, address, sats, mainchainFee)
        : await wallet.withdrawFromSidechain('thunder', address, sats, sideFeeSats, mainchainFee);
      setMoved({
        txid,
        sats,
        to: deposit ? thunder.name : ticker.name,
        arrives: deposit ? 'After about 2 blocks' : slowTime,
      });
      await refresh();
    } catch (err) {
      setMoveError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (moved) {
    return (
      <Panel title="" home onClose={close} footer={<PanelButton label="Done" onClick={close} />}>
        <DoneBlock title={`${formatAmount(moved.sats, unit, ticker)} is on the way to ${moved.to}`}>
          <ValueRow label="Arrives" value={moved.arrives} />
          <ValueRow label="TXID" value={shortKeep(moved.txid, 4)} onClick={() => void copyText(moved.txid)} />
        </DoneBlock>
      </Panel>
    );
  }

  const chainBox = (
    <MoveBox
      key="chain"
      icon={<ChainIcon name={thunder.binary} size={18} />}
      title={thunder.name}
      subtitle={amount(chainSats)}
      menu={[{ label: thunder.name, onSelect: () => {} }]}
    />
  );
  const l1Box = <MoveBox key="l1" icon={<StackIcon size={18} />} title={ticker.name} subtitle={amount(l1Sats)} />;

  const addressRow =
    !addressOpen && address !== '' && addressFilledIn ? (
      <SumRow label="To Address" value={shortKeep(address, 6)} onClick={() => setAddressOpen(true)} />
    ) : (
      <FieldRow
        icon={<ArrowDownIcon size={18} />}
        label="To Address"
        hint={deposit ? `s${thunder.slot}_…` : `Enter an ${ticker.name} address`}
        value={typedAddress ?? filled.data ?? ''}
        onChange={(value) => {
          setTypedAddress(value);
          setMoveError(null);
        }}
        autoFocus={addressOpen}
        detail={filled.isPending ? 'Waiting for an address' : null}
        trailing={
          address === '' && deposit ? (
            <span className="flex items-center gap-3">
              <PanelLink
                label="Paste"
                onClick={() =>
                  void navigator.clipboard.readText().then(
                    (t) => setTypedAddress(t.trim()),
                    () => {},
                  )
                }
              />
              <PanelLink
                label="New"
                onClick={() => {
                  setTypedAddress(null);
                  void filled.next();
                }}
              />
            </span>
          ) : undefined
        }
      />
    );

  return (
    <Panel
      title="Move"
      home
      onClose={close}
      footer={
        <>
          <p className="text-center text-[14px]">{note}</p>
          <div className="h-3" />
          {shownError && <FormError text={shownError} />}
          <PanelButton label="Move" busy={busy} disabled={!canMove} onClick={() => void move()} />
        </>
      }
    >
      <AmountField
        text={text}
        unit={unit}
        ticker={ticker}
        onText={(value) => {
          setText(value);
          setMoveError(null);
        }}
        onUnit={(next, value) => {
          setUnit(next);
          setText(value);
        }}
        onMax={maxSats === null ? undefined : () => setText(amountText(maxSats, unit))}
      />
      <div className="relative flex flex-col gap-2">
        {deposit ? [l1Box, chainBox] : [chainBox, l1Box]}
        <button
          type="button"
          aria-label="Change Direction"
          onClick={turn}
          className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink"
        >
          <ArrowsLeftRightIcon size={16} className="rotate-90" />
        </button>
      </div>
      <div className="h-4" />
      {!deposit && (
        <>
          <div className="flex gap-2">
            <SpeedCard title="Fast" time="In minutes" detail={`Not for ${thunder.name}`} selected={false} />
            <SpeedCard
              title="Slow"
              time={slowTime}
              detail={`Fee ${amount(mainchainFee === null ? null : sideFeeSats + mainchainFee)}`}
              selected
              onClick={() => {}}
            />
          </div>
          <div className="h-4" />
          <SumRow label="Sidechain Fee" value={amount(sideFeeSats)} />
        </>
      )}
      <EditRow
        label="Mainchain Fee"
        value={deposit ? (depositFeeEdit ?? (depositFeeSats === null ? '' : coinInputText(depositFeeSats))) : payoutFee}
        shown={mainchainFee === null ? null : formatCoin(mainchainFee, ticker.symbol)}
        onChange={(value) => {
          setMoveError(null);
          if (deposit) {
            setDepositFeeEdit(value);
          } else {
            setPayoutFee(value);
          }
        }}
      />
      {deposit && (
        <>
          {estimateFailed && depositFeeEdit === null && (
            <p className="pt-2 text-[14px] text-negative">
              {`No fee estimate yet. Paying the ${minimumFeeRate} ${ticker.subunitSingular}/vB minimum.`}
            </p>
          )}
          <Menu
            className="w-full"
            items={depositFeeTargets.map((t) => ({
              label: depositFeeTargetLabel(t),
              onSelect: () => {
                setTarget(t);
                setDepositFeeEdit(null);
              },
            }))}
            trigger={(toggle) => <SumRow label="Fee Target" value={depositFeeTargetLabel(target)} onClick={toggle} />}
          />
        </>
      )}
      {addressRow}
    </Panel>
  );
}
