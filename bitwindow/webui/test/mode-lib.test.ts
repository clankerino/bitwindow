import { describe, expect, it } from 'vitest';
import { chainInMode, pageInMode, parseGatewayUrl, parseMode, parseWalletNetwork } from '@/lib/mode';

describe('build mode', () => {
  it('reads the mode, node by default', () => {
    expect(parseMode(undefined)).toBe('node');
    expect(parseMode('')).toBe('node');
    expect(parseMode('node')).toBe('node');
    expect(parseMode('public')).toBe('public');
    expect(() => parseMode('server')).toThrow('NEXT_PUBLIC_BITWINDOW_MODE');
  });

  it('needs an https gateway in public mode only', () => {
    expect(parseGatewayUrl('node', undefined)).toBe('');
    expect(parseGatewayUrl('public', 'https://gw.example.com/')).toBe('https://gw.example.com');
    expect(parseGatewayUrl('public', 'http://localhost:8080')).toBe('http://localhost:8080');
    expect(() => parseGatewayUrl('public', undefined)).toThrow('NEXT_PUBLIC_GATEWAY_URL');
    expect(() => parseGatewayUrl('public', 'http://gw.example.com')).toThrow('https');
  });

  it('reads the wallet network, eCash by default', () => {
    expect(parseWalletNetwork(undefined)).toBe('signet');
    expect(parseWalletNetwork('ecash')).toBe('ecash');
    expect(parseWalletNetwork('signet')).toBe('signet');
    expect(() => parseWalletNetwork('litecoin')).toThrow('NEXT_PUBLIC_WALLET_NETWORK');
  });

  it('keeps every page in node mode, and only the browser wallet pages in public mode', () => {
    expect(pageInMode('/mining', 'node')).toBe(true);
    for (const path of ['/mining', '/settings/conf', '/logs', '/console', '/multisig', '/utxos', '/psbt-signer']) {
      expect(pageInMode(path, 'public')).toBe(false);
    }
    for (const path of ['/', '/wallet', '/send', '/receive', '/sidechains', '/chain', '/explorer', '/settings']) {
      expect(pageInMode(path, 'public')).toBe(true);
    }
    expect(chainInMode('bitnames', 'node')).toBe(true);
    expect(chainInMode('bitnames', 'public')).toBe(false);
    expect(chainInMode('thunder', 'public')).toBe(true);
  });
});
