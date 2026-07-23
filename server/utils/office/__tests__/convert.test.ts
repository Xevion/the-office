import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildAnnotatedTemplate,
  buildLineRecord,
  buildSay,
  flattenSay,
  parseEpisodeXml,
  type ParsedQuote,
} from '../../../../scripts/convert-episode';
import { isSceneHeader, parseJsonlLine, type JsonlRecord } from '../schema';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const dataDir = join(repoRoot, 'data');

describe('buildSay', () => {
  it('splits a single leading bracket from the rest of the line', () => {
    expect(buildSay('[on the phone] Yes')).toEqual([{ act: 'on the phone' }, ' Yes']);
  });

  it('keeps a bracket-only line as a single-element array', () => {
    expect(buildSay('[Laughing]')).toEqual([{ act: 'Laughing' }]);
  });

  it('keeps a bracket-free line as a bare string', () => {
    expect(buildSay('Plain line.')).toBe('Plain line.');
  });

  it('splits a line with two brackets into ordered segments', () => {
    expect(buildSay('A [gestures] B [nods] C')).toEqual([
      'A ',
      { act: 'gestures' },
      ' B ',
      { act: 'nods' },
      ' C',
    ]);
  });
});

describe('QuoteText round-trip', () => {
  it('flattens buildSay(text) back to the original text for every 1-01 quote', () => {
    const scenes = parseEpisodeXml(join(dataDir, 'normalization', 'compile', '1-01.xml'));
    const quotes = scenes.flatMap((scene) => scene.quotes);
    expect(quotes.length).toBe(273);
    for (const quote of quotes) {
      expect(flattenSay(buildSay(quote.text))).toBe(quote.text);
    }
  });
});

describe('buildAnnotatedTemplate', () => {
  it('remaps the 2-04 compound-speaker fixture positionally', () => {
    const characters = [{ slug: 'dwight' }, { slug: 'michael' }];
    expect(buildAnnotatedTemplate('{Dwight} and {Michael}', characters)).toBe(
      '{dwight} and {michael}',
    );
  });

  it('builds who/as for the compound line via buildLineRecord', () => {
    const quote: ParsedQuote = {
      text: '[singing] Ryan started the fire! It was always burning--',
      annotated: true,
      speakerText: '{Dwight} and {Michael}',
      characters: [{ slug: 'dwight' }, { slug: 'michael' }],
    };
    const record = buildLineRecord(quote);
    expect(record.who).toEqual(['dwight', 'michael']);
    expect(record.as).toBe('{dwight} and {michael}');
  });
});

describe('01-01.jsonl scene headers', () => {
  const records: JsonlRecord[] = readFileSync(join(dataDir, 'episodes', '01-01.jsonl'), 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map(parseJsonlLine);
  const headers = records.filter(isSceneHeader);

  it('has 50 scene-header records', () => {
    expect(headers.length).toBe(50);
  });

  it('marks scenes 39-50 as deleted 1-12, in order', () => {
    const deletedHeaders = headers.slice(38);
    expect(deletedHeaders.map((header) => header.deleted)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
  });

  it('leaves scenes 1-38 without a deleted marker', () => {
    const airedHeaders = headers.slice(0, 38);
    expect(airedHeaders.every((header) => header.deleted === undefined)).toBe(true);
  });
});
