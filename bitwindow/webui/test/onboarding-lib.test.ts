import { describe, expect, it } from 'vitest';
import { confirmIndexes, passwordError, phraseWords, wrongWord } from '@/lib/onboarding';

const phrase = 'one two three four five six seven eight nine ten eleven twelve';

describe('onboarding lib', () => {
  it('asks for a password of 8 characters, typed two times', () => {
    expect(passwordError('short', 'short')).toBe('Use at least 8 characters');
    expect(passwordError('long enough', 'long enougH')).toBe('The passwords are not the same');
    expect(passwordError('long enough', 'long enough')).toBeNull();
  });

  it('picks three different places in order', () => {
    const values = [0.9, 0.1, 0.1, 0.5];
    expect(confirmIndexes(12, () => values.shift() ?? 0)).toEqual([1, 6, 10]);
  });

  it('finds the first word that does not match', () => {
    expect(wrongWord(phrase, [1, 6, 10], ['two', ' Seven ', 'eleven'])).toBeNull();
    expect(wrongWord(phrase, [1, 6, 10], ['two', 'eight', 'eleven'])).toBe(6);
    expect(wrongWord(phrase, [1, 6, 10], ['two'])).toBe(6);
  });

  it('splits a pasted phrase', () => {
    expect(phraseWords('  One\ttwo\n three  ')).toEqual(['one', 'two', 'three']);
  });
});
