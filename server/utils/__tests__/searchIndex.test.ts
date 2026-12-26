import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { countBySeason, decodeIds, filterBySeason } from '../../../app/lib/searchFilters';
import type { EpisodeRange } from '../../../app/lib/searchFilters';
import { office } from '../office';
import { buildQuoteSearchIndex } from '../searchIndex';
import type { SearchDocTuple, SearchManifest } from '../searchIndex';

const outDir = mkdtempSync(join(tmpdir(), 'search-index-'));
afterAll(() => rmSync(outDir, { recursive: true }));

const read = <T>(path: string) =>
  JSON.parse(readFileSync(join(outDir, '_search', path), 'utf8')) as T;

describe('speaker artifacts', () => {
  buildQuoteSearchIndex(outDir);
  const manifest = read<SearchManifest>('manifest.json');
  const docAt = (id: number) =>
    read<SearchDocTuple[]>(`${manifest.build}/d/${Math.floor(id / manifest.docBlock)}.json`)[
      id % manifest.docBlock
    ]!;
  const idsOf = (slug: string) => decodeIds(read<number[]>(`${manifest.build}/w/${slug}.json`));

  it('lists exactly the lines each character speaks', () => {
    for (const { slug, appearances } of office().characters()) {
      expect(idsOf(slug).length, slug).toBe(appearances);
    }
    for (const id of idsOf('karen').slice(0, 25)) {
      expect(manifest.speakers[docAt(id)[3]]).toContain('Karen');
    }
  });

  it('includes lines spoken together with someone else', () => {
    const together = idsOf('phyllis').some((id) =>
      manifest.speakers[docAt(id)[3]]!.includes(' and '),
    );
    expect(together).toBe(true);
  });

  it('can find every word that is spoken', () => {
    const shards = Array.from({ length: manifest.termShards }, (_, i) =>
      read<[string, unknown][]>(`${manifest.build}/t/${i}.json`),
    );
    const indexed = new Set(shards.flat().map(([term]) => term));
    const { terms } = read<{ terms: string[] }>(`${manifest.build}/fuzzy.json`);
    expect(terms.filter((term) => !indexed.has(term))).toEqual([]);
  });

  it('names speakers in full, unlike the scripts', () => {
    expect(manifest.speakers[docAt(idsOf('hide')[0]!)[3]]).toBe('Hidetoshi Hasegawa');
  });

  it('narrows and counts matches by season', () => {
    let start = 0;
    const ranges = manifest.episodes.map(([, , season, , count]): EpisodeRange => {
      const range = { season, start, end: start + count };
      start = range.end;
      return range;
    });
    const ids = idsOf('karen');
    const counts = countBySeason(ids, ranges);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(ids.length);

    const third = filterBySeason(ids, ranges, 3);
    expect(third.length).toBe(counts[3]);
    for (const id of third.slice(0, 25)) expect(manifest.episodes[docAt(id)[0]]![2]).toBe(3);
  });
});
