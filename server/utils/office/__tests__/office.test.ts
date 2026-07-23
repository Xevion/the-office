import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadOffice } from '../index';
import { isSceneHeader, parseJsonlLine, type JsonlRecord } from '../schema';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const dataDir = join(repoRoot, 'data');

describe('loadOffice', () => {
  it('loads full metadata plus the 01-01 dialogue without throwing', () => {
    expect(() => loadOffice(dataDir)).not.toThrow();
  });

  it('resolves the episode by key and by slug', () => {
    const office = loadOffice(dataDir);
    expect(office.episode('01-01')).toBeDefined();
    expect(office.episodeBySlug('pilot')).toBeDefined();
  });

  it('lists every episode from metadata', () => {
    const office = loadOffice(dataDir);
    expect(office.episodes().length).toBe(186);
  });

  it('exposes dialogue for only the 01-01 slice and loads the rest as metadata', () => {
    const office = loadOffice(dataDir);
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const withDialogue = office
      .episodes()
      .filter(
        (e) => office.episode(`${pad2(e.seasonNumber)}-${pad2(e.episodeNumber)}`)!.quoteCount() > 0,
      );
    expect(withDialogue.length).toBe(1);
    expect(office.episode('04-08')).toBeDefined();
    expect(office.episode('04-08')!.quoteCount()).toBe(0);
    expect(office.episode('04-08')!.scenes()).toEqual([]);
  });
});

describe('office.characters()', () => {
  const office = loadOffice(dataDir);
  const characters = office.characters();

  it('has exactly 93 roster entries', () => {
    expect(characters.length).toBe(93);
  });

  it('is sorted by appearances desc, then name asc', () => {
    for (let i = 1; i < characters.length; i += 1) {
      const prev = characters[i - 1]!;
      const curr = characters[i]!;
      const isDescending = prev.appearances > curr.appearances;
      const isTiedAndAlphabetical =
        prev.appearances === curr.appearances && prev.name.localeCompare(curr.name) <= 0;
      expect(isDescending || isTiedAndAlphabetical).toBe(true);
    }
  });
});

describe('derivations', () => {
  const office = loadOffice(dataDir);

  it('counts 273 total quotes in 01-01', () => {
    expect(office.episode('01-01')?.quoteCount()).toBe(273);
  });

  it("counts michael's 100 lines across all scenes", () => {
    expect(office.character('michael')?.lineCount()).toBe(100);
  });

  it("counts pam's 46 lines across all scenes", () => {
    expect(office.character('pam')?.lineCount()).toBe(46);
  });

  it('filters episode appearances to main and recurring characters', () => {
    const appearances = office.episode('01-01')?.appearances() ?? {};
    expect(Object.keys(appearances).length).toBe(13);
    expect(appearances).not.toHaveProperty('man');
    expect(appearances).not.toHaveProperty('documentary-crew-member');
  });

  it('computes site-wide stats for the slice', () => {
    expect(office.stats()).toEqual({ seasons: 9, episodes: 186, quotes: 273, characters: 93 });
  });
});

describe('accessor tolerance and referential integrity', () => {
  const office = loadOffice(dataDir);
  const records: JsonlRecord[] = readFileSync(join(dataDir, 'episodes', '01-01.jsonl'), 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map(parseJsonlLine);
  const whoSlugs = new Set<string>();
  for (const record of records) {
    if (isSceneHeader(record)) continue;
    (Array.isArray(record.who) ? record.who : [record.who]).forEach((s) => whoSlugs.add(s));
  }

  it('tolerates dialogue speakers absent from the 93-character roster', () => {
    expect(whoSlugs.has('man')).toBe(true);
    expect(whoSlugs.has('documentary-crew-member')).toBe(true);
    expect(office.character('michael')).toBeDefined();
    expect(office.character('man')).toBeUndefined();
    expect(office.character('documentary-crew-member')).toBeUndefined();
    const quotes = office
      .episode('01-01')!
      .scenes()
      .flatMap((scene) => scene.quotes);
    expect(quotes.length).toBeGreaterThan(0);
    for (const quote of quotes) expect(quote.speaker.length).toBeGreaterThan(0);
  });

  it('every roster character quoteCount equals its manual line tally', () => {
    const manual = new Map<string, number>();
    for (const record of records) {
      if (isSceneHeader(record)) continue;
      for (const slug of Array.isArray(record.who) ? record.who : [record.who]) {
        manual.set(slug, (manual.get(slug) ?? 0) + 1);
      }
    }
    for (const entry of office.characters()) {
      expect(office.character(entry.slug)!.lineCount()).toBe(manual.get(entry.slug) ?? 0);
    }
  });
});

describe('legacy-DTO adapter', () => {
  const office = loadOffice(dataDir);

  it('flattens a bracketed line back to its original dialogue text', () => {
    const scenes = office.episode('01-01')!.scenes();
    const quote = scenes[0]!.quotes[5]!;
    expect(quote.isAnnotated).toBe(false);
    if (quote.isAnnotated) return;
    expect(quote.character).toBe('michael');
    expect(quote.speaker).toBe('Michael Scott');
    expect(quote.text).toBe(
      "[on the phone] Yes, I'd like to speak to your office manager, please. Yes, hello. This is Michael Scott. I am the Regional Manager of Dunder Mifflin Paper Products. Just wanted to talk to you manager-a-manger.",
    );
  });
});
