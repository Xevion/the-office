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
// Relative import: nuxt.config.ts loads this under jiti, before the @/ alias resolves.
import type { Quote, Scene } from '../../app/types';

/** Underscore-prefixed so it cannot collide with the /search page route during prerender. */
export const SEARCH_DIR = '_search';
export const SEARCH_FORMAT = 7;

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

/** `[slug, name, appearances]`, so a name query can resolve to a character page. */
export type SearchCharacterTuple = [string, string, number];

export interface SearchManifest {
  format: number;
  stamp: string;
  /** Directory holding the term and doc artifacts, so document ids can never span two builds. */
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

interface EpisodeSummary {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
}

type EpisodeFile = EpisodeSummary & { scenes: Scene[] };

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ /g, '-')
    .replace(/[^\w-]+/g, '');
}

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

function sourceFiles(jsonDir: string): string[] {
  const files: string[] = [];
  for (const season of readdirSync(jsonDir).filter((name) => /^\d{2}$/.test(name))) {
    for (const name of readdirSync(join(jsonDir, season))) {
      if (name.endsWith('.json')) files.push(join(jsonDir, season, name));
    }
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

export function buildQuoteSearchIndex(publicDir: string): SearchBuildResult {
  const started = Date.now();
  const jsonDir = resolve(publicDir, 'json');
  const outDir = resolve(publicDir, SEARCH_DIR);
  const manifestPath = join(outDir, 'manifest.json');

  const files = sourceFiles(jsonDir);
  const stamp = sourceStamp(files);
  const build = createHash('sha256').update(stamp).digest('hex').slice(0, 12);
  const buildDir = join(outDir, build);
  if (existsSync(manifestPath)) {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf8')) as Partial<SearchManifest>;
    if (existing.stamp === stamp && existing.build === build && existsSync(buildDir)) {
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

  const index = newIndex();
  const episodes: SearchEpisodeTuple[] = [];
  const docs: SearchDocTuple[] = [];
  const speakers: string[] = [];
  const speakerIds = new Map<string, number>();

  for (const path of files) {
    const file = JSON.parse(readFileSync(path, 'utf8')) as EpisodeFile;
    const episodeIndex = episodes.length;
    let count = 0;
    file.scenes.forEach((scene, sceneIndex) => {
      scene.quotes.forEach((quote, quoteIndex) => {
        const speaker = resolveSpeaker(quote);
        let speakerId = speakerIds.get(speaker);
        if (speakerId === undefined) {
          speakerId = speakers.push(speaker) - 1;
          speakerIds.set(speaker, speakerId);
        }
        index.add(docs.length, quote.text);
        docs.push([episodeIndex, sceneIndex, quoteIndex, speakerId, quote.text]);
        count += 1;
      });
    });
    episodes.push([slugify(file.title), file.title, file.seasonNumber, file.episodeNumber, count]);
  }

  const exported: Record<string, string> = {};
  index.export((key, data) => {
    exported[key] = data == null ? '' : String(data);
  });
  const mapKey = Object.keys(exported).find((key) => key.endsWith('.map'));
  if (!mapKey) throw new Error('FlexSearch export produced no term map');
  const map = JSON.parse(exported[mapKey]!) as [string, unknown][];

  rmSync(outDir, { recursive: true, force: true });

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
    termShardBytes += writeJson(join(buildDir, 't', `${i}.json`), bin.entries);
  });

  const docBlocks = Math.ceil(docs.length / DOC_BLOCK);
  let docBlockBytes = 0;
  for (let i = 0; i < docBlocks; i += 1) {
    docBlockBytes += writeJson(
      join(buildDir, 'd', `${i}.json`),
      docs.slice(i * DOC_BLOCK, (i + 1) * DOC_BLOCK),
    );
  }

  const fuzzy = buildFuzzy(docs);
  const fuzzyBytes = writeJson(join(buildDir, 'fuzzy.json'), fuzzy);

  const characterRecords = JSON.parse(
    readFileSync(join(jsonDir, 'characters.json'), 'utf8'),
  ) as Record<string, { name: string; appearances: number }>;
  const characters: SearchCharacterTuple[] = Object.entries(characterRecords)
    .map(([slug, record]) => [slug, record.name, record.appearances] as SearchCharacterTuple)
    .sort((a, b) => b[2] - a[2]);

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
  const manifestBytes = writeJson(manifestPath, manifest);

  return {
    outDir,
    files: 2 + TERM_SHARDS + docBlocks,
    totalBytes: manifestBytes + termShardBytes + docBlockBytes + fuzzyBytes,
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

export function ensureQuoteSearchIndex(rootDir: string): SearchBuildResult {
  const result = buildQuoteSearchIndex(resolve(rootDir, 'public'));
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
