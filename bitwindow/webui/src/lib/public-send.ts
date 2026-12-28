import { coinInputText, formatCoin, formatSubunits, parseCoin } from '@/lib/format';
import type { WalletNetworkName } from '@/lib/mode';
import type { Ticker } from '@/lib/ticker';

/** The unit of an amount field: the coin, or its subunit. */
export type AmountUnit = 'coin' | 'sub';

/** Sats of the text of an amount field in unit, or null when the text is no amount. */
export function parseAmount(text: string, unit: AmountUnit): bigint | null {
  if (unit === 'coin') {
    return parseCoin(text);
  }
  const digits = text.trim().replace(/[ ,]/g, '');
  return /^\d+$/.test(digits) ? BigInt(digits) : null;
}

/** The field text of sats in unit. */
export function amountText(sats: bigint, unit: AmountUnit): string {
  return unit === 'coin' ? coinInputText(sats) : sats.toString();
}

/** sats in unit, such as "0.0010,0000 ECX" or "100 000 szats". */
export function formatAmount(sats: bigint, unit: AmountUnit, ticker: Ticker): string {
  return unit === 'coin' ? formatCoin(sats, ticker.symbol) : formatSubunits(sats, ticker.subunit);
}

export function unitSymbol(unit: AmountUnit, ticker: Ticker): string {
  return unit === 'coin' ? ticker.symbol : ticker.subunit;
}

/** The fee targets of a send, in blocks. */
export const sendFeeTargets = [1, 3, 6] as const;

/** The name of a fee target in blocks. */
export function feeTargetLabel(confTarget: number): string {
  return confTarget === 1 ? 'Next Block' : `${confTarget} Blocks`;
}

/** A fee rate with one decimal only when the rate has one, such as "2 szat/vB". */
export function feeRateLabel(satPerVByte: number, ticker: Ticker): string {
  const rate = Number.isInteger(satPerVByte) ? satPerVByte.toFixed(0) : satPerVByte.toFixed(1);
  return `${rate} ${ticker.subunitSingular}/vB`;
}

/** What the Fee row shows before the fee is known: the target and its rate. */
export function feeChoiceLabel(confTarget: number, satPerVByte: number | undefined, ticker: Ticker): string {
  return satPerVByte === undefined
    ? feeTargetLabel(confTarget)
    : `${feeTargetLabel(confTarget)} · ${feeRateLabel(satPerVByte, ticker)}`;
}

/** The balance after a send of total, or null while one of them is not known. */
export function balanceAfterSats(balance: bigint | undefined, total: bigint | undefined): bigint | null {
  return balance === undefined || total === undefined ? null : balance - total;
}

/** The confirmation targets of a deposit, in blocks. */
export const depositFeeTargets = [1, 3, 6, 24] as const;

export function depositFeeTargetLabel(confTarget: number): string {
  return confTarget === 1 ? 'Next Block (1)' : `${confTarget} Blocks`;
}

/** The size of a deposit: two inputs, the sidechain output and change. */
export const depositTxVBytes = 10 + 2 * 148 + 2 * 34;

/** The rate a deposit pays when the node has no estimate. */
export const minimumFeeRate = 1;

export function feeSatsForRate(satPerVByte: number, vBytes: number): bigint {
  return BigInt(Math.ceil(satPerVByte * vBytes));
}

/** The mainchain fee a withdrawal pays to the miners: 0.0001 coins. */
export const defaultPayoutFeeSats = 10_000n;

/** The most that a deposit can move: the balance less the fee, never below zero. */
export function maxDepositSats(balance: bigint | undefined, feeSats: bigint | null): bigint | null {
  if (balance === undefined || feeSats === null) {
    return null;
  }
  const max = balance - feeSats;
  return max > 0n ? max : 0n;
}

/** The most that a withdrawal can move: the sidechain balance less both fees, never below zero. */
export function maxWithdrawSats(balance: bigint | undefined, sidechainFee: bigint, mainchainFee: bigint | null): bigint | null {
  if (balance === undefined || mainchainFee === null) {
    return null;
  }
  const max = balance - sidechainFee - mainchainFee;
  return max > 0n ? max : 0n;
}

/** The votes a withdrawal bundle needs on network. */
export function withdrawalVoteThreshold(network: WalletNetworkName): number {
  switch (network) {
    case 'mainnet':
      return 13150;
    case 'ecash':
      return 6048;
    default:
      return 5;
  }
}

function blockTime(blocks: number): [number, string] {
  const minutes = blocks * 10;
  if (minutes < 120) {
    return [minutes, 'minute'];
  }
  if (minutes < 2880) {
    return [Math.round(minutes / 60), 'hour'];
  }
  if (minutes < 20160) {
    return [Math.round(minutes / 1440), 'day'];
  }
  return [Math.round(minutes / 10080), 'week'];
}

/** The time a bundle takes to get more than threshold votes, such as "6 to 12 weeks". */
export function withdrawalDuration(threshold: number): string {
  const [low, lowUnit] = blockTime(threshold + 1);
  const [high, highUnit] = blockTime(threshold * 2);
  return lowUnit === highUnit ? `${low} to ${high} ${highUnit}s` : `${low} ${lowUnit}s to ${high} ${highUnit}s`;
}

/** The first keep and the last keep characters of a long id. */
export function shortKeep(id: string, keep: number): string {
  return id.length <= keep * 2 + 1 ? id : `${id.slice(0, keep)}…${id.slice(-keep)}`;
}

/** An address in groups of four characters. */
export function addressChunks(address: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < address.length; i += 4) {
    chunks.push(address.slice(i, i + 4));
  }
  return chunks;
}

/** error with a capital first letter. */
export function plainError(error: string): string {
  return error === '' ? error : error[0].toUpperCase() + error.slice(1);
}
