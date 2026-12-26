import { describe, expect, it } from 'vitest';
import { closeness, plainWords, rankByCloseness, toPassages } from '../searchMatch';

describe('closeness', () => {
  const words = plainWords("that's what she said");
  it.each([
    ["A, that's what she said, and B, I wanted it", 2],
    ['Thats what she said.', 2],
    ['No! That\u2019s what she said.', 2],
    ["She said that's what they want.", 1],
    ['What about second base? Like if Michael said that he got to second base', 0],
  ])('%s', (text, expected) => {
    expect(closeness(text, words)).toBe(expected);
  });

  it('tells apart words that only sound alike', () => {
    expect(closeness('Watch this.', plainWords('what'))).toBe(0);
    expect(closeness('Whatever.', plainWords('what'))).toBe(2);
  });
});

it('ranks exact phrases first and otherwise keeps the order', () => {
  const texts: Record<number, string> = {
    1: 'theft of identity',
    2: 'a',
    3: 'identity theft',
    4: 'b',
  };
  expect(rankByCloseness([2, 1, 4, 3], (id) => texts[id]!, ['identity', 'theft'])).toEqual([
    3, 1, 2, 4,
  ]);
});

describe('toPassages', () => {
  /** Two scenes of ten lines. */
  const sceneOf = (id: number) => (id >= 0 && id < 20 ? String(Math.floor(id / 10)) : undefined);

  it('joins hits whose surroundings meet, and leaves distant ones apart', () => {
    expect(toPassages([2, 4, 7, 11], 1, sceneOf)).toEqual([
      [1, 2, 3, 4, 5, 6, 7, 8],
      [10, 11, 12],
    ]);
    expect(toPassages([2, 6], 1, sceneOf)).toEqual([
      [1, 2, 3],
      [5, 6, 7],
    ]);
  });

  it('never crosses a scene or runs off the end', () => {
    expect(toPassages([9, 10], 1, sceneOf)).toEqual([
      [8, 9],
      [10, 11],
    ]);
    expect(toPassages([0, 19], 1, sceneOf)).toEqual([
      [0, 1],
      [18, 19],
    ]);
  });

  it('keeps the order of the best hits', () => {
    expect(toPassages([15, 3, 14], 1, sceneOf)).toEqual([
      [13, 14, 15, 16],
      [2, 3, 4],
    ]);
  });
});
