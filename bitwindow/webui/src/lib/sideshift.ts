import type { SideShiftAsset, SideShiftCoin } from '@/gen/web/v1/sideshift_pb';

/** The coin of the network, as a SideShift.ai shift side. */
export const ecxCoin = { coin: 'ECX', network: 'ecx' } as const;

/** The only network where the wallet holds the coin that SideShift.ai sells. */
export const sideShiftNetwork = 'ecash';

/** The asset that a picker selects first. */
const firstPick = 'USDT tron';

/** The assets at the top of a picker, before the others in name order. */
const topAssets = ['BTC bitcoin', 'ETH ethereum', 'USDT tron', 'USDT ethereum', 'USDC ethereum', 'USDC solana', 'SOL solana', 'LTC litecoin'];

export const assetKey = (a: { coin: string; network: string }): string => `${a.coin} ${a.network}`;

/** The name of a network, such as "Tron" for "tron". */
export function networkName(network: string): string {
  return network === '' ? '' : network[0].toUpperCase() + network.slice(1);
}

/** The picker text of an asset, such as "USDT · Tron". */
export function assetLabel(a: { coin: string; network: string }): string {
  return `${a.coin} · ${networkName(a.network)}`;
}

function isEcx(a: SideShiftAsset): boolean {
  return a.coin.toUpperCase() === ecxCoin.coin && a.network === ecxCoin.network;
}

/** The assets that pay for ECX (deposit) or that ECX buys (settle), top assets first. A memo network is out: the wallet sends no memo. */
export function shiftAssets(assets: readonly SideShiftAsset[], side: 'deposit' | 'settle'): SideShiftAsset[] {
  const usable = assets.filter((a) => !isEcx(a) && !a.memo && !(side === 'deposit' ? a.depositOffline : a.settleOffline));
  const rank = (a: SideShiftAsset) => {
    const i = topAssets.indexOf(assetKey(a));
    return i === -1 ? topAssets.length : i;
  };
  return usable.sort((a, b) => rank(a) - rank(b) || assetLabel(a).localeCompare(assetLabel(b)));
}

/** The asset that a picker of assets selects first. */
export function firstAsset(assets: readonly SideShiftAsset[]): SideShiftAsset | undefined {
  return assets.find((a) => assetKey(a) === firstPick) ?? assets[0];
}

/** A shift side of an asset. */
export function shiftCoin(a: { coin: string; network: string }): Pick<SideShiftCoin, 'coin' | 'network'> {
  return { coin: a.coin, network: a.network };
}

/** A decimal text of SideShift.ai with at most `digits` decimals and no zeros at the end, such as "0.06712141". */
export function decimalText(text: string, digits = 8): string {
  const [whole, fraction = ''] = text.trim().split('.');
  const cut = fraction.slice(0, digits).replace(/0+$/, '');
  return cut === '' ? whole : `${whole}.${cut}`;
}

/** The sats of a decimal coin text. Decimals after the eighth are cut. Null for text that is no amount. */
export function decimalSats(text: string): bigint | null {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text.trim());
  if (!match) {
    return null;
  }
  return BigInt(match[1]) * 100_000_000n + BigInt((match[2] ?? '').slice(0, 8).padEnd(8, '0'));
}

/** The settle amount of a deposit of sats at rate, as decimal text. */
export function estimateText(sats: bigint, rate: string): string {
  const value = (Number(sats) / 1e8) * Number(rate);
  return Number.isFinite(value) ? decimalText(value.toFixed(8)) : '0';
}

/** The statuses after which a shift does not change. */
const finalStatuses: ReadonlySet<string> = new Set(['settled', 'refunded', 'expired']);

/** True when a shift with status does not change, so a read again gives nothing new. */
export function shiftEnded(status: string): boolean {
  return finalStatuses.has(status);
}

/** The steps of a buy that are done: 0 while SideShift.ai waits for the deposit, 3 when the ECX arrived. */
export function buyStepsDone(status: string): number {
  switch (status) {
    case 'pending':
    case 'processing':
    case 'review':
      return 1;
    case 'settling':
      return 2;
    case 'settled':
      return 3;
    default:
      return 0;
  }
}

/** The steps of a sale that are done: 0 until SideShift.ai confirms the ECX, 3 when the payout went out. */
export function sellStepsDone(status: string): number {
  switch (status) {
    case 'processing':
    case 'review':
    case 'settling':
      return 1;
    case 'settled':
      return 3;
    default:
      return 0;
  }
}
