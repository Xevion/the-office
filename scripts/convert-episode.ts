/**
 * Mechanical converter: compiled episode XML -> data/episodes/SS-EE.jsonl.
 *
 * Also emits the characters.toml / episodes.toml slice needed to load the
 * converted episode(s). Dialogue text is copied verbatim from `<QuoteText>`
 * and only split at `[...]` bracket boundaries - never reworded or trimmed.
 *
 * Usage: node scripts/convert-episode.ts <season>-<episode> [<season>-<episode> ...]
 *   e.g. node scripts/convert-episode.ts 1-01
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { stringify as stringifyToml } from 'smol-toml';

import {
  charactersFileSchema,
  episodesFileSchema,
  jsonlRecordSchema,
  type CharacterProfileRecord,
  type CharacterType,
  type CharactersFile,
  type EpisodeMetaRecord,
  type EpisodesFile,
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

interface CharacterDescription {
  name: string;
  summary?: string;
  actor?: string;
}

interface EpisodeDescription {
  title: string;
  description: string;
}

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
  Quote: RawQuote[];
}

interface RawDocument {
  SceneList: { Scene: RawScene[] };
}

function loadJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
}

function capitalizeWord(word: string): string {
  return word.length === 0 ? word : word[0].toUpperCase() + word.slice(1);
}

function titleCaseFromSlug(slug: string): string {
  return slug.split('-').map(capitalizeWord).join(' ');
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
    isArray: (name) => name === 'Scene' || name === 'Quote' || name === 'Character',
  });

  const doc = parser.parse(xml) as RawDocument;

  return doc.SceneList.Scene.map((scene) => ({
    deletedIndex: scene['@_deleted'] === 'true' ? Number(scene['@_deleted_scene']) : null,
    quotes: scene.Quote.map((quote) => ({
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

function collectSlugs(scenes: ParsedScene[]): Set<string> {
  const slugs = new Set<string>();
  for (const scene of scenes) {
    for (const quote of scene.quotes) {
      for (const character of quote.characters) {
        slugs.add(character.slug);
      }
    }
  }
  return slugs;
}

function buildCharactersFile(
  slugs: Iterable<string>,
  descriptions: Record<string, CharacterDescription>,
  types: Record<string, string>,
): CharactersFile {
  const file: CharactersFile = {};
  for (const slug of [...slugs].sort()) {
    const type = types[slug];
    if (!type) {
      throw new Error(`No character type for slug "${slug}" in data/normalization/truth/meta.json`);
    }

    const description = descriptions[slug];
    const profile: CharacterProfileRecord = {
      name: description?.name ?? titleCaseFromSlug(slug),
      type: type as CharacterType,
    };
    if (description?.actor) profile.actor = description.actor;
    if (description?.summary) profile.summary = description.summary;

    file[slug] = profile;
  }
  return file;
}

function buildEpisodeMeta(
  season: number,
  episode: number,
  episodeDescriptions: EpisodeDescription[][],
): EpisodeMetaRecord {
  const seasonEpisodes = episodeDescriptions[season - 1];
  if (!seasonEpisodes) {
    throw new Error(`No season ${season} in data/normalization/episode_descriptions.json`);
  }
  const meta = seasonEpisodes[episode - 1];
  if (!meta) {
    throw new Error(
      `No episode ${episode} in season ${season} of data/normalization/episode_descriptions.json`,
    );
  }
  return { title: meta.title, season, number: episode, description: meta.description };
}

function writeToml(file: object, outPath: string): void {
  writeFileSync(outPath, stringifyToml(file) + '\n', 'utf-8');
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

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/convert-episode.ts <season>-<episode> [...]');
    process.exit(1);
  }

  const episodeKeys = args.map(parseEpisodeArg);

  const characterDescriptions = loadJson<Record<string, CharacterDescription>>(
    join(normalizationDir, 'character_descriptions.json'),
  );
  const characterTypes = loadJson<Record<string, string>>(
    join(normalizationDir, 'truth', 'meta.json'),
  );
  const episodeDescriptions = loadJson<EpisodeDescription[][]>(
    join(normalizationDir, 'episode_descriptions.json'),
  );

  const allSlugs = new Set<string>();
  const episodesFile: EpisodesFile = {};

  for (const { season, episode, key, sourceStem } of episodeKeys) {
    const xmlPath = join(compileDir, `${sourceStem}.xml`);
    const scenes = parseEpisodeXml(xmlPath);
    const records = buildJsonlRecords(scenes);

    const outPath = join(dataDir, 'episodes', `${key}.jsonl`);
    writeJsonl(records, outPath);
    console.log(`Wrote ${records.length} records to ${outPath}`);

    for (const slug of collectSlugs(scenes)) allSlugs.add(slug);
    episodesFile[key] = buildEpisodeMeta(season, episode, episodeDescriptions);
  }

  const charactersFile = buildCharactersFile(allSlugs, characterDescriptions, characterTypes);
  charactersFileSchema.parse(charactersFile);
  writeToml(charactersFile, join(dataDir, 'characters.toml'));
  console.log(`Wrote ${Object.keys(charactersFile).length} characters to data/characters.toml`);

  episodesFileSchema.parse(episodesFile);
  writeToml(episodesFile, join(dataDir, 'episodes.toml'));
  console.log(`Wrote ${Object.keys(episodesFile).length} episodes to data/episodes.toml`);
}

// Only run when executed directly (`node scripts/convert-episode.ts ...`), not when
// imported by tests for its pure functions.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
