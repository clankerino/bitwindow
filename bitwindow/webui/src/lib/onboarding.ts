import { generateMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

export const welcomePath = '/welcome';
export const createPath = '/welcome/create';
export const restorePath = '/welcome/restore';
export const unlockPath = '/unlock';

/** The pages that public mode shows with no unlocked wallet. */
export const onboardingPaths = [welcomePath, createPath, restorePath, unlockPath];

export const minPasswordLength = 8;

/** Why a new password cannot be used, or null. */
export function passwordError(password: string, repeat: string): string | null {
  if (password.length < minPasswordLength) {
    return `Use at least ${minPasswordLength} characters`;
  }
  if (password !== repeat) {
    return 'The passwords are not the same';
  }
  return null;
}

/** The word counts of a BIP39 phrase. */
export const wordCounts = [12, 15, 18, 21, 24];

/** A new BIP39 phrase of 12 or 24 words. */
export function newPhrase(count: 12 | 24): string[] {
  return generateMnemonic(wordlist, count === 24 ? 256 : 128).split(' ');
}

/** The words of a pasted phrase, with the case and the spaces made plain. */
export function phraseWords(text: string): string[] {
  return text.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function wordCountList(): string {
  const counts = wordCounts.map(String);
  return `${counts.slice(0, -1).join(', ')} or ${counts[counts.length - 1]}`;
}

export type Spread = { fields: string[]; pasteError: string | null };

/**
 * Puts value into box index. A paste of a whole phrase fills the boxes from the start and sets their count. A shorter
 * paste fills forward from index. A paste that does not fit goes nowhere, so no word is lost.
 */
export function spreadImport(fields: string[], index: number, value: string): Spread {
  const words = phraseWords(value);
  if (words.length < 2) {
    return { fields: fields.map((f, i) => (i === index ? value : f)), pasteError: null };
  }
  if (wordCounts.includes(words.length)) {
    return { fields: words, pasteError: null };
  }
  if (index + words.length > fields.length) {
    return {
      fields: fields.map((f, i) => (i === index ? '' : f)),
      pasteError: `You pasted ${words.length} words. A seed phrase has ${wordCountList()} words.`,
    };
  }
  const filled = fields.map((f, i) => (i >= index && i < index + words.length ? words[i - index] : f));
  return { fields: filled, pasteError: null };
}

/** Puts value into box index of a fixed count of boxes. A paste of the whole phrase fills them from the start. */
export function spreadReenter(fields: string[], index: number, value: string): string[] {
  const words = phraseWords(value);
  if (words.length < 2) {
    return fields.map((f, i) => (i === index ? value : f));
  }
  const start = words.length === fields.length ? 0 : index;
  return fields.map((f, i) => (i >= start && i < start + words.length ? words[i - start] : f));
}

const entered = (fields: string[]) => fields.map((f) => f.trim().toLowerCase()).filter(Boolean);

export type Status = { text: string; tone: 'muted' | 'success' | 'error' };

/** True when every box holds a word and the phrase has a valid BIP39 checksum. */
export function importValid(fields: string[]): boolean {
  const words = entered(fields);
  return words.length === fields.length && validateMnemonic(words.join(' '), wordlist);
}

/** How far the pasted phrase is, or why it makes no wallet. */
export function importStatus(fields: string[], pasteError: string | null): Status {
  if (pasteError) {
    return { text: pasteError, tone: 'error' };
  }
  const count = entered(fields).length;
  if (count !== fields.length) {
    return { text: `${count} of ${fields.length} words entered`, tone: 'muted' };
  }
  return importValid(fields)
    ? { text: 'Valid checksum', tone: 'success' }
    : { text: 'These words are not a valid BIP39 phrase — check for a typo', tone: 'error' };
}

/** True when the boxes hold the words of the phrase. */
export function reenterMatches(words: string[], fields: string[]): boolean {
  return fields.length === words.length && words.every((w, i) => fields[i].trim().toLowerCase() === w);
}

/** How far the check of the written words is. */
export function reenterStatus(words: string[], fields: string[]): Status {
  const count = entered(fields).length;
  if (count === words.length) {
    const wrong = words.findIndex((w, i) => fields[i].trim().toLowerCase() !== w);
    if (wrong >= 0) {
      return { text: `Word ${wrong + 1} does not match your backup`, tone: 'error' };
    }
  }
  return { text: `${count} of ${words.length} entered`, tone: reenterMatches(words, fields) ? 'success' : 'muted' };
}
