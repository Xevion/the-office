import { describe, expect, it, vi } from 'vitest';
import { buildSnippet } from '../snippet';

// Stands in for the search index's encoder, which spells words by sound.
vi.mock('@/composables/useQuoteSearch', () => ({
  encodeSearchTerms: (word: string) => [word.toLowerCase().replace('ph', 'f')],
}));

const marked = (text: string, ...words: string[]) =>
  buildSnippet(
    text,
    words.map((word) => ({ word, terms: [word.replace('ph', 'f')] })),
  ).segments.flatMap((segment) => (segment.matched ? [segment.text] : []));

describe('highlighting', () => {
  it('marks a phrase in one piece and nothing else', () => {
    expect(
      marked("Uh, that's what she said. What? She left.", 'thats', 'what', 'she', 'said'),
    ).toEqual(["that's what she said"]);
  });

  it('marks separate words when the phrase is not there', () => {
    expect(marked('Battlestar? Bears eat beets.', 'bears', 'beets')).toEqual(['Bears', 'beets']);
  });

  it('leaves out quotation marks around a word', () => {
    expect(marked("He said 'parkour' again", 'parkour')).toEqual(['parkour']);
  });

  it('falls back to words that sound alike only when none is spelled the same', () => {
    expect(marked('A foto and a photo', 'photo')).toEqual(['photo']);
    expect(marked('A foto', 'photo')).toEqual(['foto']);
  });

  it('ignores the lone letter a possessive leaves behind', () => {
    const words = [{ word: 'phils', terms: ['fil', 's'] }];
    const { segments } = buildSnippet('Fil is so silly', words);
    expect(segments.filter(({ matched }) => matched).map(({ text }) => text)).toEqual(['Fil']);
  });
});
