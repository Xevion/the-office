import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { Charset, Encoder, Index } from 'flexsearch';
// Relative imports: nuxt.config.ts loads this under jiti, before the @/ alias resolves.
import type { Quote } from '../../app/types';
import { encodeIds } from '../../app/lib/searchFilters';
import { loadOffice } from './office';
import { defaultDataDir } from './office/load';

/** Underscore-prefixed so it cannot collide with the /search page route during prerender. */
export const SEARCH_DIR = '_search';
export const SEARCH_FORMAT = 13;

const TERM_SHARDS = 64;
const DOC_BLOCK = 128;
const SPLIT_THRESHOLD = 60_000;
const ENCODER_NAME = 'LatinAdvanced';

export interface SearchIndexConfig {
  tokenize: 'forward';
  resolution: number;
  encoder: typeof ENCODER_NAME;
}

/** `[slug, title, seasonNumber, episodeNumber, quoteCount]` */
export type SearchEpisodeTuple = [string, string, number, number, number];

/** `[slug, name, appearances, color, label]`, for name matches, speaker filters and name colors. */
export type SearchCharacterTuple = [string, string, number, string | null, string];

export interface SearchManifest {
  format: number;
  stamp: string;
  /** Directory holding the artifacts, named by a hash of their contents so it can be cached forever. */
  build: string;
  quotes: number;
  docBlock: number;
  docBlocks: number;
  termShards: number;
  /** Vocabulary size of the trigram fuzzy artifact; 0 means no fuzzy fallback was built. */
  fuzzyTerms: number;
  config: SearchIndexConfig;
  speakers: string[];
  episodes: SearchEpisodeTuple[];
  characters: SearchCharacterTuple[];
  /** Term prefix (3 chars, else 2) to term-shard number. A missing prefix means zero matches. */
  routes: Record<string, number>;
}

/** `[episodeIndex, sceneIndex, quoteIndex, speakerIndex, text]` */
export type SearchDocTuple = [number, number, number, number, string];

/**
 * Trigram spell-correction vocabulary, loaded only when a query returns nothing.
 * `grams` maps a padded 3-gram to the indices in `terms` that contain it; `freq`
 * is each term's document count, used to bias correction toward common words.
 */
export interface FuzzyArtifact {
  terms: string[];
  freq: number[];
  grams: Record<string, number[]>;
}

export interface SearchBuildResult {
  outDir: string;
  files: number;
  totalBytes: number;
  manifestBytes: number;
  termShardBytes: number;
  docBlockBytes: number;
  fuzzyBytes: number;
  quotes: number;
  terms: number;
  elapsedMs: number;
  skipped: boolean;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function searchIndexConfig(): SearchIndexConfig {
  return { tokenize: 'forward', resolution: 3, encoder: ENCODER_NAME };
}

function newIndex(): Index {
  const config = searchIndexConfig();
  return new Index({
    tokenize: config.tokenize,
    resolution: config.resolution,
    context: false,
    encoder: Charset[config.encoder],
  });
}

function resolveSpeaker(quote: Quote): string {
  if (!quote.isAnnotated) return quote.speaker;
  return quote.speaker.replace(/{([^}]+)}/g, (_, slug: string) => quote.characters[slug] ?? slug);
}

/** Space-padded 3-grams so word boundaries participate in the overlap score. */
export function trigramsOf(term: string): string[] {
  const padded = `  ${term} `;
  const grams: string[] = [];
  for (let i = 0; i < padded.length - 2; i += 1) grams.push(padded.slice(i, i + 3));
  return grams;
}

function buildFuzzy(docs: SearchDocTuple[]): FuzzyArtifact {
  const encoder = new Encoder(Charset[ENCODER_NAME]);
  const freqByTerm = new Map<string, number>();
  for (const doc of docs) {
    for (const token of new Set(encoder.encode(doc[4]))) {
      if (!token) continue;
      freqByTerm.set(token, (freqByTerm.get(token) ?? 0) + 1);
    }
  }
  const terms = [...freqByTerm.keys()];
  const freq = terms.map((term) => freqByTerm.get(term)!);
  const grams: Record<string, number[]> = {};
  terms.forEach((term, index) => {
    for (const gram of new Set(trigramsOf(term))) (grams[gram] ??= []).push(index);
  });
  return { terms, freq, grams };
}

/** Source files whose mtime+size compose the incremental-build stamp. */
function sourceFiles(dataDir: string): string[] {
  const files = ['characters.toml', 'speakers.toml', 'episodes.toml'].map((name) =>
    join(dataDir, name),
  );
  const episodesDir = join(dataDir, 'episodes');
  for (const name of readdirSync(episodesDir)) {
    if (name.endsWith('.jsonl')) files.push(join(episodesDir, name));
  }
  return files.sort();
}

function sourceStamp(files: string[]): string {
  let newest = 0;
  let bytes = 0;
  for (const file of files) {
    const info = statSync(file);
    if (info.mtimeMs > newest) newest = info.mtimeMs;
    bytes += info.size;
  }
  return `${SEARCH_FORMAT}:${files.length}:${bytes}:${Math.round(newest)}`;
}

function writeJson(path: string, value: unknown): number {
  const body = JSON.stringify(value);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  return Buffer.byteLength(body);
}

interface TermGroup {
  key: string;
  size: number;
  entries: unknown[];
}

function groupTerms(map: [string, unknown][]): TermGroup[] {
  const byPrefix = new Map<string, TermGroup>();
  const push = (key: string, size: number, entry: unknown) => {
    let group = byPrefix.get(key);
    if (!group) byPrefix.set(key, (group = { key, size: 0, entries: [] }));
    group.size += size;
    group.entries.push(entry);
  };

  const sized = map.map(
    (entry) => [entry[0], JSON.stringify(entry).length, entry] as [string, number, unknown],
  );
  for (const [term, size, entry] of sized) push(term.slice(0, 2), size, entry);

  const oversized = new Set(
    [...byPrefix.values()].filter((group) => group.size > SPLIT_THRESHOLD).map((g) => g.key),
  );
  for (const key of oversized) byPrefix.delete(key);
  for (const [term, size, entry] of sized) {
    if (oversized.has(term.slice(0, 2))) push(term.slice(0, 3), size, entry);
  }

  return [...byPrefix.values()].sort((a, b) => b.size - a.size);
}

/** Artifacts held in memory until their contents decide which directory they belong in. */
class ArtifactSet {
  private readonly bodies = new Map<string, string>();

  /** Returns the size in bytes. */
  add(path: string, value: unknown): number {
    const body = JSON.stringify(value);
    this.bodies.set(path, body);
    return Buffer.byteLength(body);
  }

  hash(): string {
    const hash = createHash('sha256');
    for (const [path, body] of this.bodies) hash.update(`${path}\0${body}\0`);
    return hash.digest('hex').slice(0, 12);
  }

  write(dir: string): void {
    for (const [path, body] of this.bodies) {
      const file = join(dir, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, body);
    }
  }
}

export interface SearchBuildOptions {
  /** Rebuilds even when the data files are unchanged, to pick up changes to the indexing code. */
  force?: boolean;
}

export function buildQuoteSearchIndex(
  publicDir: string,
  { force = false }: SearchBuildOptions = {},
): SearchBuildResult {
  const started = Date.now();
  const dataDir = defaultDataDir();
  const outDir = resolve(publicDir, SEARCH_DIR);
  const manifestPath = join(outDir, 'manifest.json');

  const files = sourceFiles(dataDir);
  const stamp = sourceStamp(files);
  if (!force && existsSync(manifestPath)) {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf8')) as Partial<SearchManifest>;
    if (existing.stamp === stamp && existing.build && existsSync(join(outDir, existing.build))) {
      return {
        outDir,
        files: 0,
        totalBytes: 0,
        manifestBytes: 0,
        termShardBytes: 0,
        docBlockBytes: 0,
        fuzzyBytes: 0,
        quotes: existing.quotes ?? 0,
        terms: 0,
        elapsedMs: Date.now() - started,
        skipped: true,
      };
    }
  }

  const office = loadOffice(dataDir);
  const index = newIndex();
  const episodes: SearchEpisodeTuple[] = [];
  const docs: SearchDocTuple[] = [];
  const speakers: string[] = [];
  const speakerIds = new Map<string, number>();
  const idsBySlug = new Map<string, number[]>();

  for (const item of office.episodes()) {
    const view = office.episode(`${pad2(item.seasonNumber)}-${pad2(item.episodeNumber)}`)!;
    const episodeIndex = episodes.length;
    let count = 0;
    view.fullNameScenes().forEach((scene, sceneIndex) => {
      scene.entries.forEach((quote, quoteIndex) => {
        if ('direction' in quote) return;
        const speaker = resolveSpeaker(quote);
        let speakerId = speakerIds.get(speaker);
        if (speakerId === undefined) {
          speakerId = speakers.push(speaker) - 1;
          speakerIds.set(speaker, speakerId);
        }
        const text = quote.manner ? `[${quote.manner}] ${quote.text}` : quote.text;
        const slugs = quote.isAnnotated ? Object.keys(quote.characters) : [quote.character];
        for (const slug of slugs) {
          const ids = idsBySlug.get(slug);
          if (ids) ids.push(docs.length);
          else idsBySlug.set(slug, [docs.length]);
        }
        index.add(docs.length, text);
        docs.push([episodeIndex, sceneIndex, quoteIndex, speakerId, text]);
        count += 1;
      });
    });
    episodes.push([item.slug, item.title, item.seasonNumber, item.episodeNumber, count]);
  }

  const exported: Record<string, string> = {};
  index.export((key, data) => {
    exported[key] = data == null ? '' : String(data);
  });
  // A large term map is exported in several numbered parts.
  const map = Object.keys(exported)
    .filter((key) => key.endsWith('.map'))
    .flatMap((key) => JSON.parse(exported[key]!) as [string, unknown][]);
  if (map.length === 0) throw new Error('FlexSearch export produced no term map');

  const artifacts = new ArtifactSet();
  const bins = Array.from({ length: TERM_SHARDS }, () => ({ size: 0, entries: [] as unknown[] }));
  const routes: Record<string, number> = {};
  for (const group of groupTerms(map)) {
    let target = 0;
    for (let i = 1; i < bins.length; i += 1) {
      if (bins[i]!.size < bins[target]!.size) target = i;
    }
    bins[target]!.size += group.size;
    bins[target]!.entries.push(...group.entries);
    routes[group.key] = target;
  }

  let termShardBytes = 0;
  bins.forEach((bin, i) => {
    termShardBytes += artifacts.add(`t/${i}.json`, bin.entries);
  });

  const docBlocks = Math.ceil(docs.length / DOC_BLOCK);
  let docBlockBytes = 0;
  for (let i = 0; i < docBlocks; i += 1) {
    docBlockBytes += artifacts.add(`d/${i}.json`, docs.slice(i * DOC_BLOCK, (i + 1) * DOC_BLOCK));
  }

  const fuzzy = buildFuzzy(docs);
  const fuzzyBytes = artifacts.add('fuzzy.json', fuzzy);

  const characters: SearchCharacterTuple[] = office
    .characters()
    .map((c): SearchCharacterTuple => [c.slug, c.name, c.appearances, c.color, c.label])
    .sort((a, b) => b[2] - a[2]);

  let speakerBytes = 0;
  for (const [slug] of characters) {
    const ids = idsBySlug.get(slug) ?? [];
    speakerBytes += artifacts.add(`w/${slug}.json`, encodeIds(ids));
  }

  const build = artifacts.hash();
  const manifest: SearchManifest = {
    format: SEARCH_FORMAT,
    stamp,
    build,
    quotes: docs.length,
    docBlock: DOC_BLOCK,
    docBlocks,
    termShards: TERM_SHARDS,
    fuzzyTerms: fuzzy.terms.length,
    config: searchIndexConfig(),
    speakers,
    episodes,
    characters,
    routes,
  };
  rmSync(outDir, { recursive: true, force: true });
  artifacts.write(join(outDir, build));
  const manifestBytes = writeJson(manifestPath, manifest);

  return {
    outDir,
    files: 2 + TERM_SHARDS + docBlocks + characters.length,
    totalBytes: manifestBytes + termShardBytes + docBlockBytes + fuzzyBytes + speakerBytes,
    manifestBytes,
    termShardBytes,
    docBlockBytes,
    fuzzyBytes,
    quotes: docs.length,
    terms: map.length,
    elapsedMs: Date.now() - started,
    skipped: false,
  };
}

export function ensureQuoteSearchIndex(
  rootDir: string,
  options?: SearchBuildOptions,
): SearchBuildResult {
  const result = buildQuoteSearchIndex(resolve(rootDir, 'public'), options);
  const size = `${(result.totalBytes / 1024 / 1024).toFixed(2)} MB`;
  if (result.skipped) {
    console.log(`[search] index up to date (${result.quotes} quotes)`);
  } else {
    console.log(
      `[search] indexed ${result.quotes} quotes, ${result.terms} terms into ${result.files} files (${size}) in ${result.elapsedMs}ms`,
    );
  }
  return result;
}
