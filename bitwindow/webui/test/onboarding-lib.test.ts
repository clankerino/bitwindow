import { describe, expect, it } from 'vitest';
import {
  importStatus,
  importValid,
  newPhrase,
  passwordError,
  phraseWords,
  reenterMatches,
  reenterStatus,
  spreadImport,
  spreadReenter,
} from '@/lib/onboarding';
import { testMnemonic } from './wallet-chain';

const words = testMnemonic.split(' ');
const empty = (n: number) => Array<string>(n).fill('');

describe('onboarding lib', () => {
  it('asks for a password of 8 characters, typed two times', () => {
    expect(passwordError('short', 'short')).toBe('Use at least 8 characters');
    expect(passwordError('long enough', 'long enougH')).toBe('The passwords are not the same');
    expect(passwordError('long enough', 'long enough')).toBeNull();
  });

  it('splits a pasted phrase', () => {
    expect(phraseWords('  One\ttwo\n three  ')).toEqual(['one', 'two', 'three']);
  });

  it('makes new phrases of 12 and 24 valid words', () => {
    expect(newPhrase(12)).toHaveLength(12);
    expect(importValid(newPhrase(24))).toBe(true);
  });

  it('fills the boxes from a paste', () => {
    expect(spreadImport(empty(24), 5, testMnemonic)).toEqual({ fields: words, pasteError: null });
    expect(spreadImport(empty(12), 10, 'a b').fields.slice(10)).toEqual(['a', 'b']);
    expect(spreadImport(empty(12), 11, 'a b c')).toEqual({
      fields: empty(12),
      pasteError: 'You pasted 3 words. A seed phrase has 12, 15, 18, 21 or 24 words.',
    });
    expect(spreadImport(empty(12), 2, 'Ab').fields[2]).toBe('Ab');
  });

  it('shows how far the pasted phrase is', () => {
    expect(importStatus(empty(12), null)).toEqual({ text: '0 of 12 words entered', tone: 'muted' });
    expect(importStatus(words, null)).toEqual({ text: 'Valid checksum', tone: 'success' });
    expect(importStatus([...words.slice(0, 11), words[0]], null).tone).toBe('error');
    expect(importStatus(words, 'pasted').text).toBe('pasted');
  });

  it('checks the written words', () => {
    const typed = spreadReenter(empty(12), 3, testMnemonic.toUpperCase());
    expect(reenterMatches(words, typed)).toBe(true);
    expect(reenterStatus(words, typed)).toEqual({ text: '12 of 12 entered', tone: 'success' });
    expect(reenterStatus(words, ['x', ...words.slice(1)]).text).toBe('Word 1 does not match your backup');
    expect(reenterStatus(words, ['x', ...empty(11)])).toEqual({ text: '1 of 12 entered', tone: 'muted' });
  });
});
