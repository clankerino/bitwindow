
import type { WalletNetworkName } from '@/lib/mode';

/** The panels of the Thunder Home page. */
export type ThunderPanel = 'send' | 'receive' | 'move';

export function thunderPanel(value: string | null): ThunderPanel | null {
  return value === 'send' || value === 'receive' || value === 'move' ? value : null;
}

export function thunderPanelHref(panel: ThunderPanel | null): string {
  return panel ? `/chain?name=thunder&panel=${panel}` : '/chain?name=thunder';
}

/** The votes that a withdrawal bundle needs on the network. */
export function withdrawalVoteThreshold(network: WalletNetworkName): number {
  return network === 'mainnet' ? 13150 : network === 'ecash' ? 6048 : 5;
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

/** The time a slow withdrawal takes, such as "In 6 to 12 weeks". */
export function slowTime(network: WalletNetworkName): string {
  return `In ${withdrawalDuration(withdrawalVoteThreshold(network))}`;
}

/** The most that a payment can send, after the fees. Never below zero. */
export function maxAfterFees(balanceSats: bigint, feesSats: bigint): bigint {
  const left = balanceSats - feesSats;
  return left > 0n ? left : 0n;
}

/** The balance after a payment, or null while the payment is not valid. */
export function balanceAfter(balanceSats: bigint, amountSats: bigint | null, feeSats: bigint): bigint | null {
  if (amountSats === null || amountSats <= 0n || amountSats > maxAfterFees(balanceSats, feeSats)) {
    return null;
  }
  return balanceSats - amountSats - feeSats;
}
