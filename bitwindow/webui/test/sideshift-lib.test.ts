import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import { SideShiftAssetSchema } from '@/gen/web/v1/sideshift_pb';
import {
  assetLabel,
  buyStepsDone,
  decimalSats,
  decimalText,
  estimateText,
  firstAsset,
  networkName,
  sellStepsDone,
  shiftAssets,
  shiftEnded,
} from '@/lib/sideshift';

const asset = (coin: string, network: string, more: { memo?: boolean; depositOffline?: boolean; settleOffline?: boolean } = {}) =>
  create(SideShiftAssetSchema, { coin, network, name: coin, ...more });

describe('sideshift lib', () => {
  it('names an asset by its ticker and network', () => {
    expect(networkName('tron')).toBe('Tron');
    expect(assetLabel({ coin: 'USDT', network: 'tron' })).toBe('USDT · Tron');
  });

  it('puts the top assets first and leaves out ECX, memo networks and offline sides', () => {
    const all = [
      asset('ZEC', 'zcash'),
      asset('AAVE', 'ethereum'),
      asset('USDT', 'tron'),
      asset('BTC', 'bitcoin'),
      asset('USDT', 'ton', { memo: true }),
      asset('ECX', 'ecx'),
      asset('GNS', 'arbitrum', { depositOffline: true }),
      asset('KITE', 'bsc', { settleOffline: true }),
    ];
    expect(shiftAssets(all, 'deposit').map(assetLabel)).toEqual([
      'BTC · Bitcoin',
      'USDT · Tron',
      'AAVE · Ethereum',
      'KITE · Bsc',
      'ZEC · Zcash',
    ]);
    expect(shiftAssets(all, 'settle').map(assetLabel)).toEqual([
      'BTC · Bitcoin',
      'USDT · Tron',
      'AAVE · Ethereum',
      'GNS · Arbitrum',
      'ZEC · Zcash',
    ]);
  });

  it('selects USDT on Tron first, else the first asset', () => {
    expect(firstAsset([asset('BTC', 'bitcoin'), asset('USDT', 'tron')])?.coin).toBe('USDT');
    expect(firstAsset([asset('BTC', 'bitcoin')])?.coin).toBe('BTC');
    expect(firstAsset([])).toBeUndefined();
  });

  it('cuts decimals and the zeros at the end', () => {
    expect(decimalText('0.0671214078')).toBe('0.0671214');
    expect(decimalText('24.3600')).toBe('24.36');
    expect(decimalText('100.000')).toBe('100');
    expect(decimalText('23008.835185')).toBe('23008.835185');
  });

  it('reads a decimal text as sats', () => {
    expect(decimalSats('1.67367238')).toBe(167_367_238n);
    expect(decimalSats('68.705762689')).toBe(6_870_576_268n);
    expect(decimalSats('2')).toBe(200_000_000n);
    expect(decimalSats('x')).toBeNull();
  });

  it('estimates the settle amount', () => {
    expect(estimateText(1_000_000_000n, '14.0025042')).toBe('140.025042');
    expect(estimateText(0n, '14')).toBe('0');
  });

  it('moves the buy steps with the status', () => {
    expect(['waiting', 'pending', 'processing', 'review', 'settling', 'settled', 'expired'].map(buyStepsDone)).toEqual([0, 1, 1, 1, 2, 3, 0]);
  });

  it('moves the sale steps with the status', () => {
    expect(['waiting', 'pending', 'processing', 'review', 'settling', 'settled'].map(sellStepsDone)).toEqual([0, 0, 1, 1, 1, 3]);
  });

  it('stops the reads of an ended shift', () => {
    expect(['settled', 'refunded', 'expired'].every(shiftEnded)).toBe(true);
    expect(['waiting', 'settling', 'refund'].some(shiftEnded)).toBe(false);
  });
});
