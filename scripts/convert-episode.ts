/**
 * Mechanical converter: compiled episode XML -> data/episodes/SS-EE.jsonl.
 *
 * Dialogue text is copied verbatim from `<QuoteText>` and only split at
 * `[...]` bracket boundaries - never reworded or trimmed.
 *
 * Usage: node scripts/convert-episode.ts <season>-<episode> [<season>-<episode> ...]
 *   e.g. node scripts/convert-episode.ts 1-01
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { XMLParser } from 'fast-xml-parser';

import {
  jsonlRecordSchema,
  type JsonlRecord,
  type LineRecord,
  type SayRecord,
  type SceneHeaderRecord,
} from '../server/utils/office/schema.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const dataDir = join(repoRoot, 'data');
const normalizationDir = join(dataDir, 'normalization');
const compileDir = join(normalizationDir, 'compile');

export interface ParsedCharacter {
  slug: string;
}

export interface ParsedQuote {
  text: string;
  annotated: boolean;
  speakerText: string;
  characters: ParsedCharacter[];
}

export interface ParsedScene {
  /** deleted_scene index (1-based) if this scene is a deleted scene, else null. */
  deletedIndex: number | null;
  quotes: ParsedQuote[];
}

interface RawCharacterElement {
  '#text': string;
  '@_type': string;
}

interface RawSpeakerText {
  '#text': string;
  '@_annotated': string;
}

interface RawQuote {
  QuoteText: string;
  Speaker: {
    SpeakerText: RawSpeakerText;
    Characters: { Character: RawCharacterElement | RawCharacterElement[] };
  };
}

interface RawScene {
  '@_deleted'?: string;
  '@_deleted_scene'?: string;
  Quote?: RawQuote[];
}

interface RawDocument {
  SceneList: { Scene: RawScene[] };
}

function parseCharacterElements(
  raw: RawCharacterElement | RawCharacterElement[],
): ParsedCharacter[] {
  const list = Array.isArray(raw) ? raw : [raw];
  return list.map((entry) => ({ slug: entry['#text'] }));
}

export function parseEpisodeXml(xmlPath: string): ParsedScene[] {
  const xml = readFileSync(xmlPath, 'utf-8');
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: false,
    parseTagValue: false,
    isArray: (name) => name === 'Scene' || name === 'Quote' || name === 'Character',
  });

  const doc = parser.parse(xml) as RawDocument;

  return doc.SceneList.Scene.map((scene) => ({
    deletedIndex: scene['@_deleted'] === 'true' ? Number(scene['@_deleted_scene']) : null,
    quotes: (scene.Quote ?? []).map((quote) => ({
      text: quote.QuoteText,
      annotated: quote.Speaker.SpeakerText['@_annotated'] === 'true',
      speakerText: quote.Speaker.SpeakerText['#text'],
      characters: parseCharacterElements(quote.Speaker.Characters.Character),
    })),
  }));
}

export const BRACKET_PATTERN = /(\[[^\]]*\])/;

/** Splits QuoteText verbatim at `[...]` boundaries; a bracket-free line stays a bare string. */
export function buildSay(text: string): SayRecord {
  if (!BRACKET_PATTERN.test(text)) return text;

  const segments: Array<string | { act: string }> = [];
  for (const token of text.split(BRACKET_PATTERN)) {
    if (token.length === 0) continue;
    if (token.startsWith('[') && token.endsWith(']')) {
      segments.push({ act: token.slice(1, -1) });
    } else {
      segments.push(token);
    }
  }
  return segments;
}

export function flattenSay(say: SayRecord): string {
  if (typeof say === 'string') return say;
  return say
    .map((segment) => (typeof segment === 'string' ? segment : `[${segment.act}]`))
    .join('');
}

/**
 * Reuses the legacy positional remap (main.py `build app`, lines 718-740):
 * split annotated SpeakerText on `{...}` placeholders, then rewrite the i-th
 * placeholder (in document order) to the i-th `<Character>` element's slug.
 */
export function buildAnnotatedTemplate(speakerText: string, characters: ParsedCharacter[]): string {
  const tokens = speakerText.split(/(\{[^}]+\})/);
  if (tokens.length > 0 && tokens[0].length === 0) tokens.shift();
  if (tokens.length > 0 && tokens[tokens.length - 1].length === 0) tokens.pop();

  const textStart = tokens[0]?.startsWith('{') ? 0 : 1;

  characters.forEach((character, i) => {
    tokens[textStart + i * 2] = `{${character.slug}}`;
  });

  return tokens.join('');
}

export function buildLineRecord(quote: ParsedQuote): LineRecord {
  const slugs = quote.characters.map((character) => character.slug);
  const who = slugs.length === 1 ? slugs[0] : slugs;
  const say = buildSay(quote.text);

  if (flattenSay(say) !== quote.text) {
    throw new Error(`Bracket-split round-trip mismatch for quote: ${JSON.stringify(quote.text)}`);
  }

  const record: LineRecord = quote.annotated
    ? { who, as: buildAnnotatedTemplate(quote.speakerText, quote.characters), say }
    : { who, say };

  return record;
}

export function buildJsonlRecords(scenes: ParsedScene[]): JsonlRecord[] {
  const records: JsonlRecord[] = [];
  scenes.forEach((scene, index) => {
    const header: SceneHeaderRecord = { scene: index + 1 };
    if (scene.deletedIndex !== null) header.deleted = scene.deletedIndex;
    records.push(header);
    for (const quote of scene.quotes) {
      records.push(buildLineRecord(quote));
    }
  });
  return records;
}

function writeJsonl(records: JsonlRecord[], outPath: string): void {
  const lines = records.map((record, i) => {
    try {
      return JSON.stringify(jsonlRecordSchema.parse(record));
    } catch (error) {
      throw new Error(`Invalid record at jsonl line ${i + 1} of ${outPath}: ${String(error)}`, {
        cause: error,
      });
    }
  });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, lines.join('\n') + '\n', 'utf-8');
}

interface EpisodeKey {
  season: number;
  episode: number;
  /** "SS-EE", both parts zero-padded to 2 digits. */
  key: string;
  /** Source XML filename component, e.g. "1-01" for season 1 (unpadded) episode 01. */
  sourceStem: string;
}

function parseEpisodeArg(arg: string): EpisodeKey {
  const match = /^(\d+)-(\d+)$/.exec(arg);
  if (!match)
    throw new Error(`Invalid episode arg "${arg}", expected "<season>-<episode>" (e.g. "1-01")`);
  const season = Number(match[1]);
  const episode = Number(match[2]);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    season,
    episode,
    key: `${pad2(season)}-${pad2(episode)}`,
    sourceStem: `${season}-${pad2(episode)}`,
  };
}

/** Every compiled source stem (e.g. "1-01"), sorted by season then episode. */
function discoverAllStems(): string[] {
  return readdirSync(compileDir)
    .filter((name) => name.endsWith('.xml'))
    .map((name) => name.slice(0, -'.xml'.length))
    .sort((a, b) => {
      const [as, ae] = a.split('-').map(Number);
      const [bs, be] = b.split('-').map(Number);
      return as - bs || ae - be;
    });
}

function main(): void {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0) {
    console.error('Usage: node scripts/convert-episode.ts <--all | <season>-<episode> [...]>');
    process.exit(1);
  }

  const args = rawArgs.includes('--all') ? discoverAllStems() : rawArgs;
  const episodeKeys = args.map(parseEpisodeArg);

  for (const { key, sourceStem } of episodeKeys) {
    const xmlPath = join(compileDir, `${sourceStem}.xml`);
    const scenes = parseEpisodeXml(xmlPath);
    const records = buildJsonlRecords(scenes);

    const outPath = join(dataDir, 'episodes', `${key}.jsonl`);
    writeJsonl(records, outPath);
    console.log(`Wrote ${records.length} records to ${outPath}`);
  }
}

// Only run when executed directly (`node scripts/convert-episode.ts ...`), not when
// imported by tests for its pure functions.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
