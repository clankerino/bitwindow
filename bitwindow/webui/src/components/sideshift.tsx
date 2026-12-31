'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useMemo, useState } from 'react';
import { errorText } from '@/components/l1-overview';
import { copyLabel, useCopy } from '@/components/modern/copy';
import { Field, Select } from '@/components/modern/field';
import { Panel } from '@/components/modern/page';
import { Button, CardError, Empty, FormError, StepRow } from '@/components/modern/parts';
import { Qr } from '@/components/modern/qr';
import { TradeConfirm } from '@/components/modern/trade';
import { CoinAmountField } from '@/components/modern/unit';
import type { SideShiftAsset, SideShiftShift } from '@/gen/web/v1/sideshift_pb';
import { WalletManagerService } from '@/gen/walletmanager/v1/walletmanager_pb';
import { coinInputText, parseCoin } from '@/lib/format';
import { publicMode } from '@/lib/mode';
import { keys, useNetwork } from '@/lib/queries';
import { useClient, usePublicSession } from '@/lib/rpc';
import {
  assetKey,
  assetLabel,
  buyStepsDone,
  decimalSats,
  decimalText,
  ecxCoin,
  estimateText,
  firstAsset,
  sellStepsDone,
  shiftAssets,
  shiftCoin,
  shiftEnded,
  sideShiftNetwork,
} from '@/lib/sideshift';
import { useMoney } from '@/lib/unit';
import { useWallet, useWalletBalance } from '@/lib/wallet-hooks';

const poweredBy = 'Powered by SideShift.ai';
const shiftPollMs = 10_000;

function useSideShiftClient() {
  return usePublicSession().sideshift;
}

function usePermissions(enabled = true) {
  const client = useSideShiftClient();
  return useQuery({
    queryKey: ['sideshift', 'permissions'],
    queryFn: () => client.getPermissions({}),
    enabled,
    staleTime: 5 * 60_000,
  });
}

function usePublicShown(): boolean {
  const network = useNetwork();
  const { wallet } = useWallet();
  const permissions = usePermissions(network.id === sideShiftNetwork && wallet !== undefined);
  return network.id === sideShiftNetwork && wallet !== undefined && permissions.data?.configured === true;
}

/** True when Home shows Buy and Sell: a browser wallet on eCash, and a server with SideShift.ai. */
export const useSideShiftShown: () => boolean = publicMode ? usePublicShown : () => false;

function useAssets(side: 'deposit' | 'settle') {
  const client = useSideShiftClient();
  const coins = useQuery({ queryKey: ['sideshift', 'coins'], queryFn: () => client.listCoins({}), staleTime: 5 * 60_000 });
  const assets = useMemo(() => shiftAssets(coins.data?.assets ?? [], side), [coins.data, side]);
  const [picked, setPicked] = useState<string | null>(null);
  const asset = assets.find((a) => assetKey(a) === picked) ?? firstAsset(assets);
  return { coins, assets, asset, pick: setPicked };
}

/** The rate and the limits of a shift from deposit to settle. */
function usePair(deposit: { coin: string; network: string } | undefined, settle: { coin: string; network: string } | undefined) {
  const client = useSideShiftClient();
  return useQuery({
    queryKey: ['sideshift', 'pair', deposit ? assetKey(deposit) : '', settle ? assetKey(settle) : ''],
    queryFn: () => client.getPair({ deposit: shiftCoin(deposit ?? ecxCoin), settle: shiftCoin(settle ?? ecxCoin) }),
    enabled: deposit !== undefined && settle !== undefined,
    staleTime: 60_000,
  });
}

/** The shift, read again until it ends. */
function useShift(first: SideShiftShift) {
  const client = useSideShiftClient();
  return useQuery({
    queryKey: ['sideshift', 'shift', first.id],
    queryFn: async () => (await client.getShift({ id: first.id })).shift ?? first,
    initialData: first,
    refetchInterval: (query) => (shiftEnded(query.state.data?.status ?? '') ? false : shiftPollMs),
  });
}

function AssetPicker({
  label,
  assets,
  asset,
  onPick,
}: {
  label: string;
  assets: SideShiftAsset[];
  asset: SideShiftAsset | undefined;
  onPick: (key: string) => void;
}) {
  return (
    <Select
      label={label}
      options={assets.map((a) => ({ value: assetKey(a), label: assetLabel(a) }))}
      selected={asset ? assetKey(asset) : null}
      onChange={assets.length > 0 ? onPick : null}
    />
  );
}

function GreyLines({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1 pt-3 text-[14px] leading-[1.25] text-ink-2">{children}</div>;
}

function PoweredBy() {
  return <div className="pt-3 text-center text-[14px] leading-[1.25] text-ink-2">{poweredBy}</div>;
}

const limitsText = (min: string, max: string, coin: string) => `Limits: ${decimalText(min)}–${decimalText(max)} ${coin}`;

/** The sheet of a country where SideShift.ai makes no shifts. */
export function BlockedPanel({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <Panel title={title} onClose={onClose}>
      <Empty>SideShift.ai is not available in your country.</Empty>
    </Panel>
  );
}

/** The steps of a shift: the done steps show a check, the steps after the current one are grey. */
function ShiftSteps({ steps, done }: { steps: { title: string; subtitle?: string }[]; done: number }) {
  return (
    <div className="flex flex-col pt-2">
      {steps.map((s, i) => (
        <StepRow key={s.title} step={i + 1} title={s.title} subtitle={s.subtitle} done={i < done} dim={i > done} />
      ))}
    </div>
  );
}

/** Buy ECX: pick the coin to pay with, then send it to the SideShift.ai deposit address. */
export function BuyPanel({ onClose }: { onClose: () => void }) {
  const title = 'Buy ECX';
  const client = useSideShiftClient();
  const permissions = usePermissions();
  const { coins, assets, asset, pick } = useAssets('deposit');
  const pair = usePair(asset, ecxCoin);
  const { wallet } = useWallet();
  const create = useMutation({
    mutationFn: async (deposit: SideShiftAsset) => {
      if (!wallet) {
        throw new Error('the wallet is not connected');
      }
      const settleAddress = await wallet.receiveAddress('l1');
      const { shift } = await client.createShift({ deposit: shiftCoin(deposit), settle: ecxCoin, settleAddress });
      if (!shift) {
        throw new Error('SideShift.ai gave no shift');
      }
      return { shift, deposit };
    },
  });

  if (permissions.data && !permissions.data.createShift) {
    return <BlockedPanel title={title} onClose={onClose} />;
  }
  if (create.data) {
    return <BuyDeposit shift={create.data.shift} deposit={create.data.deposit} onClose={onClose} />;
  }
  const failed = permissions.error ?? coins.error ?? pair.error ?? create.error;
  return (
    <Panel
      title={title}
      onClose={onClose}
      busy={create.isPending}
      footer={
        <>
          <FormError error={failed ? errorText(failed) : null} />
          <Button
            label="Continue"
            loading={create.isPending}
            onClick={asset && permissions.data?.createShift && pair.data ? () => create.mutate(asset) : null}
          />
          <PoweredBy />
        </>
      }
    >
      <AssetPicker label="Pay with" assets={assets} asset={asset} onPick={pick} />
      {asset && pair.data && (
        <GreyLines>
          <span>{`1 ${asset.coin} ≈ ${decimalText(pair.data.rate)} ECX`}</span>
          <span>{limitsText(pair.data.min, pair.data.max, asset.coin)}</span>
        </GreyLines>
      )}
    </Panel>
  );
}

/** The SideShift.ai deposit address of a buy, and the steps of the shift. */
export function BuyDeposit({ shift: first, deposit, onClose }: { shift: SideShiftShift; deposit: SideShiftAsset; onClose: () => void }) {
  const shift = useShift(first);
  const s = shift.data;
  const { copy, copied, error: copyError } = useCopy();
  const coin = deposit.coin;
  return (
    <Panel
      title="Deposit address"
      onClose={onClose}
      footer={
        <>
          <FormError error={copyError} />
          <Button
            label={copyLabel(copied === s.depositAddress, 'Copy Address')}
            icon={copied === s.depositAddress ? 'check' : undefined}
            onClick={() => copy(s.depositAddress)}
          />
          <PoweredBy />
        </>
      }
    >
      <Qr data={s.depositAddress} address={s.depositAddress} />
      <p className="pb-2 text-center text-[14px] leading-[1.25] text-ink-2">
        {`Send ${assetLabel(deposit)} to this address from another wallet, and your ECX will arrive here.`}
      </p>
      <ShiftSteps
        done={buyStepsDone(s.status)}
        steps={[
          { title: 'Waiting for your deposit', subtitle: limitsText(s.depositMin, s.depositMax, coin) },
          { title: `${coin} payment received` },
          { title: buyStepsDone(s.status) === 3 ? 'ECX received' : 'Sending ECX to your wallet' },
        ]}
      />
      <CardError error={shift.error ? errorText(shift.error) : null} />
    </Panel>
  );
}

type SaleView = { kind: 'form' } | { kind: 'confirm'; sale: Sale } | { kind: 'sent'; sale: Sale };

/** A sale that is ready to sign: the shift, the ECX that goes to it, and the send. */
type Sale = {
  shift: SideShiftShift;
  settle: SideShiftAsset;
  payout: string;
  depositSats: bigint;
  feeSats: bigint;
  estimate: string;
  send: { destinations: Record<string, bigint>; feeRateSatPerVbyte: number; subtractFeeFromAmount: boolean };
};

/** Sell ECX: an amount, the coin and the address of the payout, then the send to SideShift.ai. */
export function SellPanel({ onClose }: { onClose: () => void }) {
  const title = 'Sell ECX';
  const client = useSideShiftClient();
  const manager = useClient(WalletManagerService);
  const queryClient = useQueryClient();
  const money = useMoney();
  const { ticker } = useNetwork();
  const permissions = usePermissions();
  const { coins, assets, asset, pick } = useAssets('settle');
  const pair = usePair(ecxCoin, asset);
  const balance = useWalletBalance('l1');
  const { wallet } = useWallet();
  const [amount, setAmount] = useState('');
  const [max, setMax] = useState(false);
  const [payout, setPayout] = useState('');
  const [view, setView] = useState<SaleView>({ kind: 'form' });
  const sats = parseCoin(amount);
  const confirmed = balance.data?.confirmedSats ?? null;
  const min = pair.data ? decimalSats(pair.data.min) : null;
  const top = pair.data ? decimalSats(pair.data.max) : null;
  const outside = sats !== null && sats > 0n && min !== null && top !== null && (sats < min || sats > top);

  const review = useMutation({
    mutationFn: async ({ settle, sats }: { settle: SideShiftAsset; sats: bigint }): Promise<Sale> => {
      if (!wallet) {
        throw new Error('the wallet is not connected');
      }
      const refundAddress = await wallet.receiveAddress('l1');
      const { shift } = await client.createShift({ deposit: ecxCoin, settle: shiftCoin(settle), settleAddress: payout.trim(), refundAddress });
      if (!shift) {
        throw new Error('SideShift.ai gave no shift');
      }
      const fee = await manager.estimateFee({ confTarget: 1 });
      const send = {
        destinations: { [shift.depositAddress]: sats },
        feeRateSatPerVbyte: fee.satPerVbyte > 0 ? fee.satPerVbyte : 1,
        subtractFeeFromAmount: max,
      };
      const preview = await manager.previewSend(send);
      const depositSats = max ? sats - preview.feeSats : sats;
      return {
        shift,
        settle,
        payout: payout.trim(),
        depositSats,
        feeSats: preview.feeSats,
        estimate: estimateText(depositSats, pair.data?.rate ?? '0'),
        send,
      };
    },
    onSuccess: (sale) => setView({ kind: 'confirm', sale }),
  });

  if (permissions.data && !permissions.data.createShift) {
    return <BlockedPanel title={title} onClose={onClose} />;
  }
  if (view.kind === 'sent') {
    return <SellStatus sale={view.sale} onClose={onClose} />;
  }
  if (view.kind === 'confirm') {
    const { sale } = view;
    return (
      <TradeConfirm
        title={title}
        action="Sale"
        note={null}
        rows={[
          ['Amount (ECX)', money.coin(sale.depositSats)],
          ['Fee', money.coin(sale.feeSats)],
          ['Receive', `≈ ${sale.estimate} ${assetLabel(sale.settle)}`],
          ['Payout address', sale.payout],
        ]}
        run={async () => {
          await manager.sendTransaction(sale.send);
          await queryClient.invalidateQueries({ queryKey: keys.l1 });
          setView({ kind: 'sent', sale });
        }}
        onBack={() => setView({ kind: 'form' })}
      />
    );
  }

  const failed = permissions.error ?? coins.error ?? pair.error ?? balance.error ?? review.error;
  const ready = asset !== undefined && permissions.data?.createShift === true && pair.data !== undefined;
  const canReview = ready && sats !== null && sats > 0n && !outside && payout.trim() !== '';
  return (
    <Panel
      title={title}
      onClose={onClose}
      busy={review.isPending}
      footer={
        <>
          <FormError error={outside && pair.data ? limitsText(pair.data.min, pair.data.max, 'ECX') : null} />
          <FormError error={failed ? errorText(failed) : null} />
          <Button
            label="Review"
            loading={review.isPending}
            onClick={canReview && asset && sats !== null ? () => review.mutate({ settle: asset, sats }) : null}
          />
          <PoweredBy />
        </>
      }
    >
      <CoinAmountField
        value={amount}
        onChange={(text) => {
          setAmount(text);
          setMax(false);
        }}
        ticker={ticker}
        label={confirmed === null ? undefined : `Balance ${money.coin(confirmed)}`}
        onMax={
          confirmed !== null && confirmed > 0n
            ? () => {
                setAmount(coinInputText(confirmed));
                setMax(true);
              }
            : null
        }
      />
      <div className="flex flex-col gap-3">
        <AssetPicker label="Receive" assets={assets} asset={asset} onPick={pick} />
        <Field
          label="Payout address"
          placeholder={asset ? `${asset.coin} address` : ''}
          value={payout}
          onChange={setPayout}
        />
      </div>
      {asset && pair.data && (
        <GreyLines>
          <span>{`You get ≈ ${estimateText(sats ?? 0n, pair.data.rate)} ${asset.coin}`}</span>
        </GreyLines>
      )}
    </Panel>
  );
}

/** The steps of a sale after the ECX went out. */
export function SellStatus({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const shift = useShift(sale.shift);
  const coin = sale.settle.coin;
  return (
    <Panel title="Sell ECX" onClose={onClose} footer={<PoweredBy />}>
      <ShiftSteps
        done={sellStepsDone(shift.data.status)}
        steps={[{ title: 'ECX sent, waiting for confirmation' }, { title: `Sending ${coin}` }, { title: 'Payout sent' }]}
      />
      <CardError error={shift.error ? errorText(shift.error) : null} />
    </Panel>
  );
}

