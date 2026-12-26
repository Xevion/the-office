import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { flattenSay, whoSlugs } from '../derive';
import { defaultDataDir, loadOfficeData } from '../load';
import { isDirection, isSceneHeader } from '../schema';
import type { LineRecord } from '../schema';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true })));

function loadFixture(
  records: object[],
  speakers = 'waiter = { name = "Waiter", type = "background" }',
) {
  const root = mkdtempSync(join(tmpdir(), 'office-data-'));
  dirs.push(root);
  const data = join(root, 'data');
  mkdirSync(join(data, 'episodes'), { recursive: true });
  writeFileSync(join(data, 'characters.toml'), '[jim]\nname = "Jim Halpert"\ntype = "main"\n');
  writeFileSync(join(data, 'speakers.toml'), speakers);
  writeFileSync(
    join(data, 'episodes.toml'),
    '[01-01]\ntitle = "Pilot"\nseason = 1\nnumber = 1\ndescription = "x"\n',
  );
  writeFileSync(
    join(data, 'episodes', '01-01.jsonl'),
    records.map((record) => JSON.stringify(record)).join('\n'),
  );
  return loadOfficeData(data);
}

describe('loading rejects broken data', () => {
  it('accepts characters, minor speakers and directions', () => {
    const records = [{ scene: 1 }, { who: 'jim', to: 'waiter', say: 'Hi.' }, { act: 'Jim waves' }];
    expect(loadFixture(records).episodes[0]!.records).toEqual(records);
  });

  it.each<[string, object[], RegExp]>([
    ['an undeclared speaker', [{ scene: 1 }, { who: 'jmi', say: 'Hi.' }], /01-01\.jsonl:2.*"jmi"/],
    ['an undeclared addressee', [{ scene: 1 }, { who: 'jim', to: 'pam', say: 'Hi.' }], /"pam"/],
    [
      'a label naming someone who is not speaking',
      [{ scene: 1 }, { who: 'jim', as: "{waiter}'s Radio", say: 'Hi.' }],
      /"waiter"/,
    ],
    [
      'an empty scene',
      [{ scene: 1 }, { scene: 2 }, { who: 'jim', say: 'Hi.' }],
      /scene 1 is empty/,
    ],
    ['a gap in scene numbers', [{ scene: 2 }, { who: 'jim', say: 'Hi.' }], /expected scene 1/],
  ])('rejects %s', (_, records, message) => {
    expect(() => loadFixture(records)).toThrow(message);
  });

  it('rejects two people labelled alike in one episode', () => {
    const speakers = 'other-jim = { name = "Jim", type = "background" }';
    const records = [{ scene: 1 }, { who: 'jim', say: 'Hi.' }, { who: 'other-jim', say: 'Hi.' }];
    expect(() => loadFixture(records, speakers)).toThrow(/"jim" and "other-jim".*"Jim"/);
  });

  it('rejects a slug declared both as a character and as a minor speaker', () => {
    const speakers = 'jim = { name = "Jim", type = "background" }';
    expect(() => loadFixture([{ scene: 1 }, { who: 'jim', say: 'Hi.' }], speakers)).toThrow(
      /"jim"/,
    );
  });
});

describe('dialogue text', () => {
  const lines: { at: string; line: LineRecord; last: boolean }[] = [];
  const used = new Set<string>();
  const raw = loadOfficeData(defaultDataDir());
  for (const { key, records } of raw.episodes) {
    records.forEach((record, index) => {
      if (isSceneHeader(record) || isDirection(record)) return;
      const next = records[index + 1];
      lines.push({
        at: `${key}:${index + 1}`,
        line: record,
        last: next === undefined || isSceneHeader(next),
      });
      for (const slug of [...whoSlugs(record), ...[record.to ?? []].flat()]) used.add(slug);
    });
  }
  const failing = (test: (entry: (typeof lines)[number]) => boolean) =>
    lines.filter(test).map(({ at }) => at);

  it('has no brackets outside a direction', () => {
    const spoken = ({ say }: LineRecord) =>
      [say].flat().map((part) => (typeof part === 'string' ? part : part.act));
    expect(failing(({ line }) => spoken(line).some((text) => /[[\]{}]/.test(text)))).toEqual([]);
  });

  it('never cuts a scene off after a colon', () => {
    // Stanley's sign-off in 07-06 ends in a colon but is not the last line of its scene.
    expect(failing(({ line, last }) => last && /:\]?$/.test(flattenSay(line.say)))).toEqual([]);
  });

  it('has no stray whitespace besides single blank lines between paragraphs', () => {
    const stray = /^\s|\s$|[^\S\n]{2}|[^\S\n]\n|\n[^\S\n]|(?<!\n)\n(?!\n)|\n{3}/;
    expect(failing(({ line }) => stray.test(flattenSay(line.say)))).toEqual([]);
  });

  it('uses every declared minor speaker', () => {
    expect(Object.keys(raw.speakers).filter((slug) => !used.has(slug))).toEqual([]);
  });
});
