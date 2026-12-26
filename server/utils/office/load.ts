import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { readImageMeta } from './images';
import type { ImageMetaFile } from './images';
import { charactersFileSchema, episodesFileSchema, parseJsonlLine } from './schema';
import type { CharactersFile, EpisodeMetaRecord, EpisodesFile, JsonlRecord } from './schema';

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

function readEpisodesFile(dataDir: string): EpisodesFile {
  const path = join(dataDir, 'episodes.toml');
  const parsed = parseToml(readFileSync(path, 'utf8'));
  try {
    return episodesFileSchema.parse(parsed);
  } catch (error) {
    throw new Error(`Invalid ${path}: ${(error as Error).message}`, { cause: error });
  }
}

function readEpisodeJsonl(dataDir: string, key: string): JsonlRecord[] {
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
  return records;
}

/** Reads, parses, and validates every file under `dataDir` into a raw model. */
export function loadOfficeData(dataDir: string): RawOffice {
  const characters = readCharactersFile(dataDir);
  const episodesFile = readEpisodesFile(dataDir);

  const episodes: RawEpisode[] = Object.entries(episodesFile)
    .map(([key, meta]) => ({ key, meta, records: readEpisodeJsonl(dataDir, key) }))
    .sort((a, b) => a.meta.season - b.meta.season || a.meta.number - b.meta.number);

  return { dataDir, images: readImageMeta(dirname(dataDir)), characters, episodes };
}
