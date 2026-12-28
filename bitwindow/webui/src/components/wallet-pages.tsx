'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { ArrowDownIcon, ArrowsLeftRightIcon, ArrowUpIcon, CopyIcon } from '@/components/icons';
import { QrCode } from '@/components/receive';
import { Button, Card, copyText, FieldLabel, InlineError, TextInput } from '@/components/ui';
import { formatCoin, formatSignedCoin, parseCoin, shortId } from '@/lib/format';
import { walletPath } from '@/lib/l1';
import { drivechainPath } from '@/lib/nav';
import { useNetwork } from '@/lib/queries';
import { sideFeeSats, sidechainDepositFeeSats, sidechainsOnNetwork, withdrawMainFeeSats } from '@/lib/sidechains';
import { chainInMode, walletNetworkName } from '@/lib/mode';
import type { ChainId, SendPreview, WalletTx } from '@/lib/wallet';
import { walletErrorText } from '@/components/onboarding';
import {
  useReceiveAddress,
  useRefreshWallet,
  useWallet,
  useWalletBalance,
  useWalletTransactions,
} from '@/lib/wallet-hooks';

const thunderSlot = 9;

/** A large round button with its name under it. */
export function RoundAction({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link href={href} className="flex w-[88px] flex-col items-center gap-2.5 text-[14px]">
      <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-surface text-ink sm:h-[72px] sm:w-[72px]">
        {icon}
      </span>
      {label}
    </Link>
  );
}

/** The top of a Home page: the balance of chain, a note on the pending part, and the round actions. */
export function BalanceHero({ chain, actions }: { chain: ChainId; actions: ReactNode }) {
  const { ticker } = useNetwork();
  const balance = useWalletBalance(chain);
  const confirmed = balance.data?.confirmedSats;
  const pending = balance.data?.pendingSats ?? 0n;
  return (
    <section aria-label="Balance" className="flex flex-col items-center gap-2 pt-4 pb-2 text-center">
      <div className="text-[42px] leading-[1.15] font-normal sm:text-[48px]">
        {confirmed === undefined ? '-' : formatCoin(confirmed, ticker.symbol)}
      </div>
      {balance.error && <InlineError>{walletErrorText(balance.error)}</InlineError>}
      {pending !== 0n && (
        <div className="text-[14px] text-ink-2">{`${formatCoin(pending, ticker.symbol)} unconfirmed`}</div>
      )}
      <div className="mt-4 flex justify-center gap-4">{actions}</div>
    </section>
  );
}

/** The Home hero of L1, with Send, Receive and Move. */
export function L1Hero({ sidechains }: { sidechains: boolean }) {
  return (
    <BalanceHero
      chain="l1"
      actions={
        <>
          <RoundAction href="/send" label="Send" icon={<ArrowUpIcon size={20} />} />
          <RoundAction href="/receive" label="Receive" icon={<ArrowDownIcon size={20} />} />
          {sidechains && <RoundAction href={drivechainPath} label="Move" icon={<ArrowsLeftRightIcon size={20} />} />}
        </>
      }
    />
  );
}

function txTitle(tx: WalletTx): string {
  return tx.amountSats < 0n ? 'Sent' : 'Received';
}

function txDetail(tx: WalletTx): string {
  const when = tx.time ? new Date(tx.time * 1000).toLocaleDateString() : 'Unconfirmed';
  return `${when} · ${shortId(tx.txid, 6)}`;
}

/** The transactions of chain, newest first, as rows on a card. */
export function ActivityCard({ chain, title, limit }: { chain: ChainId; title: string; limit?: number }) {
  const { ticker } = useNetwork();
  const txs = useWalletTransactions(chain);
  const list = [...(txs.data ?? [])].sort((a, b) => (b.time ?? Number.MAX_SAFE_INTEGER) - (a.time ?? Number.MAX_SAFE_INTEGER));
  const shown = limit ? list.slice(0, limit) : list;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        {limit !== undefined && chain === 'l1' && list.length > limit && (
          <Link href={walletPath} className="text-[14px] font-semibold">
            See All ›
          </Link>
        )}
      </div>
      {txs.error && <InlineError>{walletErrorText(txs.error)}</InlineError>}
      {txs.data && list.length === 0 && <p className="py-6 text-center text-[14px] text-ink-2">No transactions yet</p>}
      <ul className="mt-2 flex flex-col">
        {shown.map((tx) => (
          <li key={tx.txid} className="flex items-center gap-3 py-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-canvas">
              {tx.amountSats < 0n ? <ArrowUpIcon size={18} /> : <ArrowDownIcon size={18} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[16px]">{txTitle(tx)}</span>
              <span className="truncate text-[14px] text-ink-2">{txDetail(tx)}</span>
            </span>
            <span className="text-right text-[16px] whitespace-nowrap">{formatSignedCoin(tx.amountSats, ticker.symbol)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** A fresh address of chain with its QR code and a copy button. */
export function ReceiveCard({ chain, title }: { chain: ChainId; title: string }) {
  const address = useReceiveAddress(chain);
  const [copied, setCopied] = useState(false);
  return (
    <Card className="flex flex-col items-center gap-4 p-5">
      <h2 className="self-start text-[18px] font-semibold">{title}</h2>
      {address.error && <InlineError>{walletErrorText(address.error)}</InlineError>}
      {address.data && (
        <>
          <div className="rounded-card bg-white p-4 text-black">
            <QrCode text={address.data} size={200} />
          </div>
          <code className="max-w-full text-center text-[14px] break-all">{address.data}</code>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                void copyText(address.data as string).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
            >
              <CopyIcon size={14} className="mr-2" />
              {copied ? 'Copied' : 'Copy'}
            </Button>
            <Button variant="secondary" onClick={() => void address.next()}>
              New Address
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function Field({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <TextInput id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function useAction() {
  const refresh = useRefreshWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txid, setTxid] = useState<string | null>(null);
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    setTxid(null);
    try {
      setTxid(await action());
      await refresh();
    } catch (err) {
      setError(walletErrorText(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, txid, run, setError };
}

function Sent({ txid }: { txid: string }) {
  return (
    <p className="rounded-card bg-canvas p-3 text-[14px] break-all">
      Sent. Transaction <code>{txid}</code>
    </p>
  );
}

/** Sends coins of chain to an address: a preview with the fee first, then the send. */
export function SendCard({ chain, title }: { chain: ChainId; title: string }) {
  const wallet = useWallet();
  const { ticker } = useNetwork();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [preview, setPreview] = useState<SendPreview | null>(null);
  const action = useAction();
  const sats = parseCoin(amount);
  const ready = wallet !== null && to.trim() !== '' && sats !== null && sats > 0n;
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-[18px] font-semibold">{title}</h2>
      <Field id={`${chain}-send-to`} label="To" value={to} onChange={(v) => {
        setTo(v);
        setPreview(null);
      }} />
      <Field id={`${chain}-send-amount`} label={`Amount (${ticker.symbol})`} value={amount} placeholder="0.00" onChange={(v) => {
        setAmount(v);
        setPreview(null);
      }} />
      {preview && (
        <dl className="flex flex-col gap-1 text-[14px]">
          <div className="flex justify-between"><dt className="text-ink-2">Fee</dt><dd>{formatCoin(preview.feeSats, ticker.symbol)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-2">Total</dt><dd>{formatCoin(preview.totalSats, ticker.symbol)}</dd></div>
        </dl>
      )}
      {action.error && <InlineError>{action.error}</InlineError>}
      {action.txid && <Sent txid={action.txid} />}
      {preview ? (
        <Button
          busy={action.busy}
          onClick={() =>
            void action.run(async () => {
              const txid = await (wallet as NonNullable<typeof wallet>).send(chain, to.trim(), sats as bigint);
              setPreview(null);
              setAmount('');
              return txid;
            })
          }
        >
          Send
        </Button>
      ) : (
        <Button
          disabled={!ready}
          busy={action.busy}
          onClick={() => {
            action.setError(null);
            (wallet as NonNullable<typeof wallet>)
              .previewSend(chain, to.trim(), sats as bigint)
              .then(setPreview)
              .catch((err: unknown) => action.setError(walletErrorText(err)));
          }}
        >
          Review
        </Button>
      )}
    </Card>
  );
}

/** Moves L1 coins to a Thunder address with a BIP300 deposit. */
export function DepositCard() {
  const wallet = useWallet();
  const { ticker } = useNetwork();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const action = useAction();
  const sats = parseCoin(amount);
  const ready = wallet !== null && to.trim() !== '' && sats !== null && sats > 0n;
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-[18px] font-semibold">Move to Thunder</h2>
      <p className="text-[14px] text-ink-2">
        {`A deposit moves L1 coins to Thunder. The fee is ${formatCoin(sidechainDepositFeeSats, ticker.symbol)}.`}
      </p>
      <Field id="deposit-to" label="Thunder address" value={to} onChange={setTo} />
      <Field id="deposit-amount" label={`Amount (${ticker.symbol})`} value={amount} placeholder="0.00" onChange={setAmount} />
      {action.error && <InlineError>{action.error}</InlineError>}
      {action.txid && <Sent txid={action.txid} />}
      <Button
        disabled={!ready}
        busy={action.busy}
        onClick={() =>
          void action.run(() =>
            (wallet as NonNullable<typeof wallet>).depositToSidechain(thunderSlot, to.trim(), sats as bigint, sidechainDepositFeeSats),
          )
        }
      >
        Deposit
      </Button>
    </Card>
  );
}

/** Moves Thunder coins back to an L1 address with a withdrawal. */
export function WithdrawCard() {
  const wallet = useWallet();
  const { ticker } = useNetwork();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const action = useAction();
  const sats = parseCoin(amount);
  const ready = wallet !== null && to.trim() !== '' && sats !== null && sats > 0n;
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-[18px] font-semibold">Withdraw to L1</h2>
      <p className="text-[14px] text-ink-2">
        {`The withdrawal goes out in the next bundle. Fees: ${formatCoin(sideFeeSats, ticker.symbol)} on Thunder, ${formatCoin(withdrawMainFeeSats, ticker.symbol)} on L1.`}
      </p>
      <Field id="withdraw-to" label="L1 address" value={to} onChange={setTo} />
      <Field id="withdraw-amount" label={`Amount (${ticker.symbol})`} value={amount} placeholder="0.00" onChange={setAmount} />
      {action.error && <InlineError>{action.error}</InlineError>}
      {action.txid && <Sent txid={action.txid} />}
      <Button
        disabled={!ready}
        busy={action.busy}
        onClick={() =>
          void action.run(() =>
            (wallet as NonNullable<typeof wallet>).withdrawFromSidechain('thunder', to.trim(), sats as bigint, sideFeeSats, withdrawMainFeeSats),
          )
        }
      >
        Withdraw
      </Button>
    </Card>
  );
}

/** The page column of the Modern look: one column of at most 760 px. */
export function PageColumn({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4">{children}</div>;
}

/** A page that public mode does not have. */
export function NotInMode() {
  return (
    <PageColumn>
      <Card className="p-5">
        <h2 className="text-[18px] font-semibold">Not available here</h2>
        <p className="mt-2 text-[14px] text-ink-2">This page needs a BitWindow node of your own.</p>
      </Card>
    </PageColumn>
  );
}

/** Home of node mode: the balance hero over the home page of the node. */
export function NodeHome({ children }: { children: ReactNode }) {
  const network = useNetwork();
  return (
    <>
      <L1Hero sidechains={sidechainsOnNetwork(network.id)} />
      {children}
    </>
  );
}

/** Home of public mode. */
export function PublicHome() {
  return (
    <PageColumn>
      <L1Hero sidechains={sidechainsOnNetwork(walletNetworkName)} />
      <ActivityCard chain="l1" title="Activity" limit={5} />
    </PageColumn>
  );
}

/** Thunder of public mode: its balance, receive, send and withdraw. */
export function PublicThunder() {
  return (
    <PageColumn>
      <BalanceHero chain="thunder" actions={null} />
      <ReceiveCard chain="thunder" title="Receive" />
      <SendCard chain="thunder" title="Send" />
      <WithdrawCard />
      <ActivityCard chain="thunder" title="Activity" />
    </PageColumn>
  );
}

/** The sidechain page of public mode. Only Thunder has one. */
export function PublicChainPage() {
  const name = useSearchParams().get('name') ?? '';
  return name === 'thunder' && chainInMode(name) ? <PublicThunder /> : <NotInMode />;
}
