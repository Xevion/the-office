import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadOffice } from '../index';
import { isSceneHeader, parseJsonlLine, type JsonlRecord } from '../schema';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const dataDir = join(repoRoot, 'data');

describe('loadOffice', () => {
  it('loads the 01-01 slice without throwing', () => {
    expect(() => loadOffice(dataDir)).not.toThrow();
  });

  it('resolves the episode by key and by slug', () => {
    const office = loadOffice(dataDir);
    expect(office.episode('01-01')).toBeDefined();
    expect(office.episodeBySlug('pilot')).toBeDefined();
  });

  it('lists exactly one loaded episode', () => {
    const office = loadOffice(dataDir);
    expect(office.episodes().length).toBe(1);
  });
});

describe('office.characters()', () => {
  const office = loadOffice(dataDir);
  const characters = office.characters();

  it('has exactly 15 roster entries', () => {
    expect(characters.length).toBe(15);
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
    expect(office.stats()).toEqual({ seasons: 1, episodes: 1, quotes: 273, characters: 15 });
  });
});

describe('referential integrity', () => {
  it('resolves every who id in 01-01 to a roster character', () => {
    const raw = readFileSync(join(dataDir, 'episodes', '01-01.jsonl'), 'utf8');
    const records: JsonlRecord[] = raw
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map(parseJsonlLine);

    const slugs = new Set<string>();
    for (const record of records) {
      if (isSceneHeader(record)) continue;
      const who = Array.isArray(record.who) ? record.who : [record.who];
      who.forEach((slug) => slugs.add(slug));
    }

    expect(slugs.has('documentary-crew-member')).toBe(true);
    expect(slugs.has('man')).toBe(true);

    const office = loadOffice(dataDir);
    for (const slug of slugs) {
      expect(office.character(slug)).toBeDefined();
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
