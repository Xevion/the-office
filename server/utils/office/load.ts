import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { readImageMeta } from './images';
import type { ImageMetaFile } from './images';
import { buildLabels, labelClash } from './labels';
import {
  charactersFileSchema,
  episodesFileSchema,
  isLine,
  isSceneHeader,
  parseJsonlLine,
  speakersFileSchema,
} from './schema';
import type {
  CharactersFile,
  EpisodeMetaRecord,
  EpisodesFile,
  JsonlRecord,
  LineRecord,
  SpeakersFile,
} from './schema';

/** One episode's metadata plus its jsonl records, in document order. */
export interface RawEpisode {
  key: string;
  meta: EpisodeMetaRecord;
  records: JsonlRecord[];
}

/** Parsed and schema-validated contents of data/, not yet indexed or derived. */
export interface RawOffice {
  images: ImageMetaFile;
  dataDir: string;
  characters: CharactersFile;
  /** Minor speakers, who have a name but no page. */
  speakers: SpeakersFile;
  episodes: RawEpisode[];
}

/** Walks up from cwd to find the repo's data/ directory. */
export function defaultDataDir(): string {
  let dir = process.cwd();
  for (;;) {
    const candidate = join(dir, 'data');
    if (existsSync(join(candidate, 'characters.toml'))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`Unable to locate data/characters.toml starting from ${process.cwd()}`);
}

function readCharactersFile(dataDir: string): CharactersFile {
  const path = join(dataDir, 'characters.toml');
  const parsed = parseToml(readFileSync(path, 'utf8'));
  try {
    return charactersFileSchema.parse(parsed);
  } catch (error) {
    throw new Error(`Invalid ${path}: ${(error as Error).message}`, { cause: error });
  }
}

function readSpeakersFile(dataDir: string, characters: CharactersFile): SpeakersFile {
  const path = join(dataDir, 'speakers.toml');
  const parsed = parseToml(readFileSync(path, 'utf8'));
  let speakers: SpeakersFile;
  try {
    speakers = speakersFileSchema.parse(parsed);
  } catch (error) {
    throw new Error(`Invalid ${path}: ${(error as Error).message}`, { cause: error });
  }
  const duplicate = Object.keys(speakers).find((slug) => Object.hasOwn(characters, slug));
  if (duplicate) throw new Error(`Invalid ${path}: "${duplicate}" is also in characters.toml`);
  return speakers;
}

function readEpisodesFile(dataDir: string): EpisodesFile {
  const path = join(dataDir, 'episodes.toml');
  const parsed = parseToml(readFileSync(path, 'utf8'));
  try {
    return episodesFileSchema.parse(parsed);
  } catch (error) {
    throw new Error(`Invalid ${path}: ${(error as Error).message}`, { cause: error });
  }
}

/** Why a line's references are wrong, or undefined when they all resolve. */
function referenceProblem(line: LineRecord, known: Set<string>): string | undefined {
  const speakers = [line.who].flat();
  const unknown = [...speakers, ...[line.to ?? []].flat()].find((slug) => !known.has(slug));
  if (unknown) return `"${unknown}" is in neither characters.toml nor speakers.toml`;
  const labelled = [...(line.as ?? '').matchAll(/{([^}]+)}/g)].map((match) => match[1]!);
  const absent = labelled.find((slug) => !speakers.includes(slug));
  if (absent) return `the label names "${absent}", who is not in \`who\``;
  return undefined;
}

/** Throws unless scenes are numbered in order, hold something, and refer to known people. */
function checkRecords(fileName: string, records: JsonlRecord[], known: Set<string>): void {
  let scene = 0;
  records.forEach((record, index) => {
    const at = `Invalid ${fileName}:${index + 1}`;
    if (isSceneHeader(record)) {
      scene += 1;
      if (record.scene !== scene) throw new Error(`${at}: expected scene ${scene}`);
      const next = records[index + 1];
      if (!next || isSceneHeader(next)) throw new Error(`${at}: scene ${scene} is empty`);
    } else if (isLine(record)) {
      const problem = referenceProblem(record, known);
      if (problem) throw new Error(`${at}: ${problem}`);
    }
  });
}

function readEpisodeJsonl(dataDir: string, key: string, known: Set<string>): JsonlRecord[] {
  const fileName = `${key}.jsonl`;
  const filePath = join(dataDir, 'episodes', fileName);
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8');
  const records: JsonlRecord[] = [];
  raw.split('\n').forEach((line, index) => {
    if (line.trim().length === 0) return;
    try {
      records.push(parseJsonlLine(line));
    } catch (error) {
      throw new Error(`Invalid ${fileName}:${index + 1}: ${(error as Error).message}`, {
        cause: error,
      });
    }
  });
  checkRecords(fileName, records, known);
  return records;
}

/** Reads, parses, and validates every file under `dataDir` into a raw model. */
export function loadOfficeData(dataDir: string): RawOffice {
  const characters = readCharactersFile(dataDir);
  const speakers = readSpeakersFile(dataDir, characters);
  const episodesFile = readEpisodesFile(dataDir);
  const known = new Set([...Object.keys(characters), ...Object.keys(speakers)]);

  const episodes: RawEpisode[] = Object.entries(episodesFile)
    .map(([key, meta]) => ({ key, meta, records: readEpisodeJsonl(dataDir, key, known) }))
    .sort((a, b) => a.meta.season - b.meta.season || a.meta.number - b.meta.number);

  const labels = buildLabels(speakers, characters);
  for (const { key, records } of episodes) {
    const clash = labelClash(labels, records);
    if (clash) throw new Error(`Invalid ${key}.jsonl: ${clash}`);
  }

  return { dataDir, images: readImageMeta(dirname(dataDir)), characters, speakers, episodes };
}
