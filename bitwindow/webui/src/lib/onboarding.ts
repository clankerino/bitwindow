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

/** Three different word positions to check, in order. random gives a number in [0, 1). */
export function confirmIndexes(wordCount: number, random: () => number = Math.random): number[] {
  const picked = new Set<number>();
  while (picked.size < Math.min(3, wordCount)) {
    picked.add(Math.floor(random() * wordCount));
  }
  return [...picked].sort((a, b) => a - b);
}

/** The first position whose answer is not its word, or null when all match. */
export function wrongWord(mnemonic: string, indexes: number[], answers: string[]): number | null {
  const words = mnemonic.split(' ');
  for (const [i, index] of indexes.entries()) {
    if ((answers[i] ?? '').trim().toLowerCase() !== words[index]) {
      return index;
    }
  }
  return null;
}

/** The words of a pasted phrase, with the case and the spaces made plain. */
export function phraseWords(text: string): string[] {
  return text.trim().toLowerCase().split(/\s+/).filter(Boolean);
}
