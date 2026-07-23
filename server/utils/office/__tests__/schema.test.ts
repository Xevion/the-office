import { describe, expect, it } from 'vitest';
import {
  characterProfileSchema,
  episodeMetaSchema,
  episodesFileSchema,
  jsonlRecordSchema,
} from '../schema';

describe('characterProfileSchema', () => {
  it('accepts a full valid record', () => {
    const result = characterProfileSchema.safeParse({
      name: 'Dwight Schrute',
      type: 'main',
      actor: 'Rainn Wilson',
      full_name: 'Dwight Kurt Schrute III',
      role: 'Assistant to the Regional Manager',
      aliases: ['Dwight K. Schrute'],
      summary: 'Beet farmer and paper salesman.',
      color: '#b8860b',
      portrait: { src: '/img/dwight.jpg', focus: { x: 0.5, y: 0.3 } },
      links: { imdb: 'https://www.imdb.com/name/nm0937233/' },
    });
    expect(result.success).toBe(true);
  });

  it('accepts a minimal record with no actor', () => {
    const result = characterProfileSchema.safeParse({ name: 'Man', type: 'background' });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown key', () => {
    const result = characterProfileSchema.safeParse({
      name: 'Michael Scott',
      type: 'main',
      appearances: 5,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid type', () => {
    const result = characterProfileSchema.safeParse({ name: 'Michael Scott', type: 'guest' });
    expect(result.success).toBe(false);
  });

  it('rejects a missing name', () => {
    const result = characterProfileSchema.safeParse({ type: 'main' });
    expect(result.success).toBe(false);
  });
});

describe('episodeMetaSchema', () => {
  const base = { title: 'Pilot', season: 1, number: 1, description: 'The premiere episode.' };

  it('accepts the required fields', () => {
    expect(episodeMetaSchema.safeParse(base).success).toBe(true);
  });

  it('rejects season 0', () => {
    expect(episodeMetaSchema.safeParse({ ...base, season: 0 }).success).toBe(false);
  });

  it('rejects a string season', () => {
    expect(episodeMetaSchema.safeParse({ ...base, season: '1' }).success).toBe(false);
  });

  it('rejects an unknown key', () => {
    expect(episodeMetaSchema.safeParse({ ...base, airDate: '2005-03-24' }).success).toBe(false);
  });
});

describe('episodesFileSchema', () => {
  it('rejects a badly formatted key', () => {
    const result = episodesFileSchema.safeParse({
      '1-1': { title: 'Pilot', season: 1, number: 1, description: 'x' },
    });
    expect(result.success).toBe(false);
  });

  it('accepts a well formatted key', () => {
    const result = episodesFileSchema.safeParse({
      '01-01': { title: 'Pilot', season: 1, number: 1, description: 'x' },
    });
    expect(result.success).toBe(true);
  });
});

describe('jsonlRecordSchema', () => {
  it('accepts a scene header', () => {
    expect(jsonlRecordSchema.safeParse({ scene: 1 }).success).toBe(true);
  });

  it('accepts a deleted scene header', () => {
    expect(jsonlRecordSchema.safeParse({ scene: 39, deleted: 1 }).success).toBe(true);
  });

  it('accepts a line with a bare-string say', () => {
    expect(jsonlRecordSchema.safeParse({ who: 'michael', say: 'Hello.' }).success).toBe(true);
  });

  it('accepts a line with an array say mixing strings and acts', () => {
    const result = jsonlRecordSchema.safeParse({
      who: 'michael',
      say: ['Hello ', { act: 'waves' }, ' there.'],
    });
    expect(result.success).toBe(true);
  });

  it('accepts who as a string', () => {
    expect(jsonlRecordSchema.safeParse({ who: 'michael', say: 'Hi.' }).success).toBe(true);
  });

  it('accepts who as a non-empty array', () => {
    const result = jsonlRecordSchema.safeParse({ who: ['dwight', 'michael'], say: 'Hi.' });
    expect(result.success).toBe(true);
  });

  it('rejects a record carrying both discriminators', () => {
    expect(jsonlRecordSchema.safeParse({ scene: 1, who: 'x' }).success).toBe(false);
  });

  it('rejects an empty who array', () => {
    expect(jsonlRecordSchema.safeParse({ who: [], say: 'Hi.' }).success).toBe(false);
  });

  it('rejects an act object with an extra key', () => {
    const result = jsonlRecordSchema.safeParse({
      who: 'michael',
      say: [{ act: 'waves', kind: 'gesture' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a string time', () => {
    const result = jsonlRecordSchema.safeParse({ who: 'michael', say: 'Hi.', time: '3' });
    expect(result.success).toBe(false);
  });
});
