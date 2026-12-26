/** One word of the query, and the folded forms the index knows it by. */
export interface QueryWord {
  /** Plain spelling, or empty when the query was corrected and only the folded form is known. */
  word: string;
  terms: string[];
}

/** Everything between words. An apostrophe belongs to a word only with letters on both sides. */
export const WORD_BOUNDARY =
  /((?:[^\p{L}\p{N}'\u2019]|(?<![\p{L}\p{N}])['\u2019]|['\u2019](?![\p{L}\p{N}]))+)/u;

/** Lowercased, without accents or apostrophes, so `that's` and `Thats` compare equal. */
export function plainWord(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[\p{M}'\u2019]/gu, '')
    .toLowerCase();
}

export function plainWords(text: string): string[] {
  return text
    .split(WORD_BOUNDARY)
    .map(plainWord)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
}

/**
 * How closely a line matches as written: 2 for the exact phrase, 1 for every word, 0 for a match
 * the index only made by sound. A word may be the start of a longer one.
 */
export function closeness(text: string, words: string[]): 0 | 1 | 2 {
  const spoken = plainWords(text);
  if (` ${spoken.join(' ')}`.includes(` ${words.join(' ')}`)) return 2;
  return words.every((word) => spoken.some((other) => other.startsWith(word))) ? 1 : 0;
}

/** Sorts by closeness, keeping the given order among equals. */
export function rankByCloseness(
  ids: number[],
  textOf: (id: number) => string,
  words: string[],
): number[] {
  const scores = new Map(ids.map((id) => [id, closeness(textOf(id), words)]));
  return [...ids].sort((a, b) => scores.get(b)! - scores.get(a)!);
}

/**
 * Gathers hits from one scene into passages when their surrounding lines would meet or overlap.
 * A passage takes the place of its best hit. Returns every line id each one covers, in order.
 */
export function toPassages(
  ids: number[],
  context: number,
  sceneOf: (id: number) => string | undefined,
): number[][] {
  const passageOf = new Map<number, number[]>();
  let last: { hits: number[]; scene: string | undefined } | null = null;
  for (const id of [...ids].sort((a, b) => a - b)) {
    const scene = sceneOf(id);
    if (last && last.scene === scene && id - last.hits.at(-1)! <= context * 2 + 1) {
      last.hits.push(id);
    } else {
      last = { hits: [id], scene };
    }
    passageOf.set(id, last.hits);
  }
  return [...new Set(ids.map((id) => passageOf.get(id)!))].map((hits) => {
    const scene = sceneOf(hits[0]!);
    const start = hits[0]! - context;
    const length = hits.at(-1)! + context - start + 1;
    return Array.from({ length }, (_, i) => start + i).filter((id) => sceneOf(id) === scene);
  });
}
