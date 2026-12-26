import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildScenes } from '../derive';
import { loadOffice } from '../index';
import { isLine, isSceneHeader, parseJsonlLine } from '../schema';
import type { CharactersFile, JsonlRecord } from '../schema';
import type { Direction, Quote, Scene } from '../../../../app/types';

const isQuote = (entry: Quote | Direction): entry is Quote => 'speaker' in entry;
const quotesOf = (scene: Scene) => scene.entries.filter(isQuote);

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const dataDir = join(repoRoot, 'data');
const episodesDir = join(dataDir, 'episodes');

function readEpisodeRecords(key: string): JsonlRecord[] {
  return readFileSync(join(episodesDir, `${key}.jsonl`), 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map(parseJsonlLine);
}

function readAllRecords(): JsonlRecord[] {
  return readdirSync(episodesDir)
    .filter((f) => f.endsWith('.jsonl'))
    .flatMap((f) => readEpisodeRecords(f.slice(0, -'.jsonl'.length)));
}

// Independent per-character line tally and total line count over the whole
// dataset, used to prove the accessor's derivations against a manual count.
const manualLineTally = new Map<string, number>();
let totalLines = 0;
for (const record of readAllRecords()) {
  if (!isLine(record)) continue;
  totalLines += 1;
  for (const slug of Array.isArray(record.who) ? record.who : [record.who]) {
    manualLineTally.set(slug, (manualLineTally.get(slug) ?? 0) + 1);
  }
}

describe('loadOffice', () => {
  it('loads the full dataset without throwing', () => {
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

  it('exposes dialogue for every episode, including the recovered ones', () => {
    const office = loadOffice(dataDir);
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const withDialogue = office
      .episodes()
      .filter(
        (e) => office.episode(`${pad2(e.seasonNumber)}-${pad2(e.episodeNumber)}`)!.quoteCount() > 0,
      );
    expect(withDialogue.length).toBe(office.episodes().length);
    expect(office.episode('04-08')!.quoteCount()).toBeGreaterThan(0);
    expect(office.episode('05-18')!.quoteCount()).toBeGreaterThan(0);
  });
});

describe('office.characters()', () => {
  const office = loadOffice(dataDir);
  const characters = office.characters();

  it('has exactly 111 roster entries', () => {
    expect(characters.length).toBe(111);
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

  it('derives positive line counts, with michael ahead of pam', () => {
    const michael = office.character('michael')!.lineCount();
    const pam = office.character('pam')!.lineCount();
    expect(pam).toBeGreaterThan(0);
    expect(michael).toBeGreaterThan(pam);
  });

  it('filters episode appearances to main and recurring characters', () => {
    const appearances = office.episode('01-01')?.appearances() ?? {};
    expect(Object.keys(appearances).length).toBe(13);
    expect(appearances).not.toHaveProperty('man');
    expect(appearances).not.toHaveProperty('documentary-crew-member');
  });

  it('computes site-wide stats over the full dataset', () => {
    expect(office.stats()).toEqual({
      seasons: 9,
      episodes: 186,
      quotes: totalLines,
      characters: 111,
    });
  });
});

describe('accessor tolerance and referential integrity', () => {
  const office = loadOffice(dataDir);
  const records01 = readEpisodeRecords('01-01');
  const whoSlugs01 = new Set<string>();
  for (const record of records01) {
    if (!isLine(record)) continue;
    (Array.isArray(record.who) ? record.who : [record.who]).forEach((s) => whoSlugs01.add(s));
  }

  it('tolerates dialogue speakers absent from the character roster', () => {
    expect(whoSlugs01.has('man')).toBe(true);
    expect(whoSlugs01.has('documentary-crew-member')).toBe(true);
    expect(office.character('michael')).toBeDefined();
    expect(office.character('man')).toBeUndefined();
    expect(office.character('documentary-crew-member')).toBeUndefined();
    const quotes = office.episode('01-01')!.scenes().flatMap(quotesOf);
    expect(quotes.length).toBeGreaterThan(0);
    for (const quote of quotes) expect(quote.speaker.length).toBeGreaterThan(0);
  });

  it('every roster character lineCount equals its manual full-dataset tally', () => {
    for (const entry of office.characters()) {
      expect(office.character(entry.slug)!.lineCount()).toBe(manualLineTally.get(entry.slug) ?? 0);
    }
  });
});

describe('legacy-DTO adapter', () => {
  const office = loadOffice(dataDir);

  it('keeps the display label of a line with a single speaker', () => {
    const labels = office
      .episode('02-02')!
      .scenes()
      .flatMap(quotesOf)
      .filter((quote) => quote.isAnnotated && 'kevin' in quote.characters)
      .map((quote) => quote.speaker);
    expect(labels).toContain("{kevin}'s Computer");
  });

  it('carries the delivery beside the dialogue text', () => {
    const scenes = office.episode('01-01')!.scenes();
    const quote = quotesOf(scenes[0]!)[5]!;
    expect(quote.isAnnotated).toBe(false);
    if (quote.isAnnotated) return;
    expect(quote.character).toBe('michael');
    expect(quote.speaker).toBe('Michael Scott');
    expect(quote.manner).toBe('on the phone');
    expect(quote.text).toBe(
      "Yes, I'd like to speak to your office manager, please. Yes, hello. This is Michael Scott. I am the Regional Manager of Dunder Mifflin Paper Products. Just wanted to talk to you manager-a-manger.",
    );
  });
});

describe('addressees and delivery', () => {
  const characters: CharactersFile = {
    jim: { name: 'Jim Halpert', type: 'main' },
    pam: { name: 'Pam Beesly', type: 'main' },
    dwight: { name: 'Dwight Schrute', type: 'main' },
  };
  const addressees = (records: JsonlRecord[]) =>
    buildScenes(characters, [{ scene: 1 }, ...records]).flatMap((scene) =>
      quotesOf(scene).map((quote) => quote.to),
    );

  it.each<[string, JsonlRecord[], (string[] | undefined)[]]>([
    [
      'hides the addressee when only two people speak',
      [
        { who: 'pam', say: 'Hi.' },
        { who: 'pam', to: 'jim', say: 'You there?' },
        { who: 'jim', say: 'Yes.' },
      ],
      [undefined, undefined, undefined],
    ],
    [
      'shows it once a third person speaks in the scene',
      [
        { who: 'dwight', say: 'Quiet.' },
        { who: 'pam', to: 'jim', say: 'You there?' },
        { who: 'jim', say: 'Yes.' },
      ],
      [undefined, ['Jim Halpert'], undefined],
    ],
    [
      'hides it in a crowd when the target has just spoken',
      [
        { who: 'dwight', say: 'Quiet.' },
        { who: 'jim', say: 'No.' },
        { who: 'pam', to: 'jim', say: 'Agreed.' },
      ],
      [undefined, undefined, undefined],
    ],
    [
      'shows a target who never speaks in the scene',
      [{ who: 'pam', to: 'jim', say: 'Bye.' }],
      [['Jim Halpert']],
    ],
    [
      'shows every name when several people are addressed',
      [
        { who: 'jim', say: 'Hi.' },
        { who: 'pam', to: ['jim', 'dwight'], say: 'Lunch?' },
      ],
      [undefined, ['Jim Halpert', 'Dwight Schrute']],
    ],
  ])('%s', (_, records, expected) => {
    expect(addressees(records)).toEqual(expected);
  });

  it('keeps a direction in place without counting it as the previous line', () => {
    const [scene] = buildScenes(characters, [
      { scene: 1 },
      { who: 'dwight', say: 'Quiet.' },
      { who: 'jim', say: 'No.' },
      { act: 'Pam walks in' },
      { who: 'pam', to: 'jim', mode: 'talking-head', say: 'Agreed.' },
    ]);
    expect(scene!.entries[2]).toEqual({ direction: 'Pam walks in' });
    expect(scene!.entries[3]).toMatchObject({ speaker: 'Pam Beesly', mode: 'talking-head' });
    expect(scene!.entries[3]).not.toHaveProperty('to');
  });

  it('refers only to characters or speakers that exist', () => {
    const speakers = new Set([...manualLineTally.keys()]);
    const unknown = readAllRecords()
      .flatMap((record) => (isLine(record) && record.to ? [record.to].flat() : []))
      .filter((slug) => !speakers.has(slug));
    expect(unknown).toEqual([]);
  });
});

describe('companions', () => {
  it('counts the scenes two characters both speak in', () => {
    const shared = new Map<string, number>();
    for (const file of readdirSync(episodesDir)) {
      let speakers = new Set<string>();
      const close = () => {
        if (speakers.has('erin')) {
          for (const slug of speakers) shared.set(slug, (shared.get(slug) ?? 0) + 1);
        }
        speakers = new Set();
      };
      for (const record of readEpisodeRecords(file.slice(0, -'.jsonl'.length))) {
        if (isSceneHeader(record)) close();
        else if (isLine(record)) for (const slug of [record.who].flat()) speakers.add(slug);
      }
      close();
    }

    const companions = loadOffice(dataDir).character('erin')!.detail().companions;
    expect(companions.length).toBe(6);
    for (const companion of companions) expect(companion.scenes).toBe(shared.get(companion.slug));

    shared.delete('erin');
    expect(companions[0]!.scenes).toBe(Math.max(...shared.values()));
  });
});

describe('exchanges', () => {
  const office = loadOffice(dataDir);
  const exchanges = office.exchanges(40);

  it('spreads short multi-speaker scenes across the whole show', () => {
    expect(exchanges.length).toBe(40);
    expect(new Set(exchanges.map((e) => e.episode.seasonNumber)).size).toBe(9);
    for (const { quotes } of exchanges) {
      expect(quotes.length).toBeGreaterThanOrEqual(3);
      expect(quotes.length).toBeLessThanOrEqual(6);
      expect(new Set(quotes.map((q) => q.speaker)).size).toBeGreaterThan(1);
    }
  });

  it('links only speakers who have a character page', () => {
    const linked = exchanges.flatMap((e) => Object.keys(e.speakerIndex));
    expect(linked).toContain('michael');
    for (const slug of linked) expect(office.character(slug)).toBeDefined();
  });

  it('points at the scene and episode still it was taken from', () => {
    for (const { episode, still, sceneIndex, quotes } of exchanges) {
      const { episodes } = office.season(episode.seasonNumber)!;
      expect(still).toEqual(episodes.find(({ slug }) => slug === episode.slug)!.still);
      expect(office.episodeBySlug(episode.slug)!.scenes()[sceneIndex]!.entries).toEqual(quotes);
    }
  });
});
