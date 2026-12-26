import { computed, readonly, ref } from 'vue';
import type { Encoder, Index } from 'flexsearch';
import { countBySeason, decodeIds, filterBySeason } from '@/lib/searchFilters';
import type { EpisodeRange } from '@/lib/searchFilters';
import {
  plainWord,
  plainWords,
  rankByCloseness,
  toPassages,
  WORD_BOUNDARY,
} from '@/lib/searchMatch';
import type { QueryWord } from '@/lib/searchMatch';
import { formatCount } from '@/lib/utils';

export interface QuoteLine {
  id: number;
  speaker: string;
  /** The speaker's hand-picked hue, when they have one. */
  color?: string;
  text: string;
  href: string;
}

export interface QuoteSearchResult extends QuoteLine {
  episodeTitle: string;
  seasonNumber: number;
  episodeNumber: number;
}

/** Nearby matches from one scene, with the lines around them. */
export interface Passage {
  id: number;
  episodeSlug: string;
  episodeTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  /** Rough minutes into the episode, estimated from the line's position and dialogue density. */
  minutesIn: number;
  lines: (QuoteLine & { hit: boolean })[];
}

/** A character or episode matched by name, shown above quote results. */
export interface EntityResult {
  kind: 'character' | 'episode';
  href: string;
  title: string;
  meta: string;
}

export interface QuoteSearchResponse {
  results: QuoteSearchResult[];
  /** The same quotes as `results`, gathered into the conversations they come from. */
  passages: Passage[];
  /** Matches after every filter, of which `results` is the first page. */
  total: number;
  /** Matches per season, ignoring the season filter itself. */
  seasonCounts: Record<number, number>;
  /** Matches per `cast` slug, ignoring the speaker filter itself; empty unless asked for. */
  speakerCounts: Record<string, number>;
  characters: EntityResult[];
  episodes: EntityResult[];
  /** The words that were searched for, for highlighting. */
  words: QueryWord[];
  /** True when a newer query started before this one resolved; the caller must discard it. */
  stale: boolean;
}

export interface QuoteSearchOptions {
  limit?: number;
  /** Character slug; on its own, with an empty query, lists everything they say. */
  who?: string;
  season?: number;
  /** Also count matches for each of the `cast`. */
  countSpeakers?: boolean;
}

export interface SpeakerOption {
  slug: string;
  name: string;
  /** Short name used in scripts, often just the first name. */
  label: string;
  lines: number;
  color?: string;
}

type EpisodeTuple = [string, string, number, number, number];
type CharacterTuple = [string, string, number, string | null, string];
type DocTuple = [number, number, number, number, string];

interface Manifest {
  format: number;
  build: string;
  quotes: number;
  docBlock: number;
  docBlocks: number;
  termShards: number;
  fuzzyTerms: number;
  config: { tokenize: 'forward'; resolution: number; encoder: 'LatinAdvanced' };
  speakers: string[];
  episodes: EpisodeTuple[];
  characters: CharacterTuple[];
  routes: Record<string, number>;
}

interface FuzzyArtifact {
  terms: string[];
  freq: number[];
  grams: Record<string, number[]>;
}

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 1000;
/** Cap on loose matches, where any one word of the query is enough. */
const SUGGEST_LIMIT = 100;
const CONTEXT_LINES = 1;
/** How many of the first matches are read and reordered by how closely they match as written. */
const RANK_POOL = 120;
/** Parts at least this big are known by first name alone. */
const FIRST_NAME_LINES = 400;
/** The biggest parts, offered as one-tap filters. */
const CAST_SIZE = 12;
/** Rough series-wide dialogue pace, used to turn a line's index into an estimated timestamp. */
const AVG_EPISODE_MINUTES = 22;

const manifest = ref<Manifest | null>(null);
const ready = computed(() => manifest.value !== null);
const totalQuotes = computed(() => manifest.value?.quotes ?? 0);
const speakerOptions = computed<SpeakerOption[]>(() =>
  (manifest.value?.characters ?? [])
    .map(([slug, name, lines, color, label]) => ({
      slug,
      name,
      label,
      lines,
      color: color ?? undefined,
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
);
const cast = computed(() =>
  [...speakerOptions.value].sort((a, b) => b.lines - a.lines).slice(0, CAST_SIZE),
);
const optionByName = computed(
  () => new Map(speakerOptions.value.map((option) => [option.name, option])),
);

let base = '/';
let manifestPromise: Promise<Manifest> | null = null;
let encoder: Encoder | null = null;
let index: Index | null = null;
const loadedShards = new Set<number>();
const shardPromises = new Map<number, Promise<void>>();
const docBlocks = new Map<number, DocTuple[]>();
const docPromises = new Map<number, Promise<DocTuple[]>>();
const speakerIds = new Map<string, Promise<number[]>>();
let fuzzy: FuzzyArtifact | null = null;
let fuzzyPromise: Promise<FuzzyArtifact> | null = null;

function root(): string {
  return `${base.endsWith('/') ? base : `${base}/`}_search/`;
}

/** A file of the loaded index is gone, most likely because a deployment replaced it. */
class MissingAssetError extends Error {}

async function fetchJson<T>(url: string, label: string): Promise<T> {
  const response = await fetch(url);
  if (response.status === 404) throw new MissingAssetError(`Search asset ${label} is missing.`);
  if (!response.ok) {
    throw new Error(
      `Search asset ${label} unavailable (${response.status}). Run a build to generate it.`,
    );
  }
  return (await response.json()) as T;
}

/** Term and doc artifacts live under the build hash so a stale block cannot answer a fresh manifest. */
function buildAsset(loaded: Manifest, path: string): string {
  return `${root()}${loaded.build}/${path}`;
}

async function loadManifest(): Promise<Manifest> {
  if (manifest.value) return manifest.value;
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const [loaded, flexsearch] = await Promise.all([
        fetchJson<Manifest>(`${root()}manifest.json`, 'manifest.json'),
        import('flexsearch'),
      ]);
      encoder = new flexsearch.Encoder(flexsearch.Charset[loaded.config.encoder]);
      index = new flexsearch.Index({
        tokenize: loaded.config.tokenize,
        resolution: loaded.config.resolution,
        context: false,
        encoder: flexsearch.Charset[loaded.config.encoder],
      });
      manifest.value = loaded;
      return loaded;
    })().catch((cause: unknown) => {
      manifestPromise = null;
      throw cause;
    });
  }
  return manifestPromise;
}

function forgetIndex(): void {
  manifest.value = null;
  manifestPromise = null;
  encoder = null;
  index = null;
  fuzzy = null;
  fuzzyPromise = null;
  episodeRanges = null;
  loadedShards.clear();
  shardPromises.clear();
  docBlocks.clear();
  docPromises.clear();
  speakerIds.clear();
}

/** Drops the loaded index if the site now has another, and says whether it did. */
async function dropOutdatedIndex(): Promise<boolean> {
  const loaded = manifest.value;
  if (!loaded) return false;
  const latest = await fetchJson<Manifest>(`${root()}manifest.json`, 'manifest.json');
  if (latest.build === loaded.build) return false;
  if (latest.format !== loaded.format) {
    throw new Error('The site was updated. Reload the page to keep searching.');
  }
  // Another search may have swapped the index while this one was asking.
  if (manifest.value === loaded) forgetIndex();
  return true;
}

/** Longest matching prefix wins; a term with no route exists in no shard. */
function shardFor(routes: Record<string, number>, term: string): number | null {
  return routes[term.slice(0, 3)] ?? routes[term.slice(0, 2)] ?? null;
}

async function loadShard(loaded: Manifest, shard: number): Promise<void> {
  if (loadedShards.has(shard)) return;
  let promise = shardPromises.get(shard);
  if (!promise) {
    promise = fetchJson<unknown[]>(buildAsset(loaded, `t/${shard}.json`), `t/${shard}.json`).then(
      (entries) => {
        /** FlexSearch 0.8 merges '1.map' imports, so only this shard's entries need importing. */
        index?.import('1.map', JSON.stringify(entries));
        loadedShards.add(shard);
      },
    );
    promise.catch(() => shardPromises.delete(shard));
    shardPromises.set(shard, promise);
  }
  await promise;
}

async function loadDocBlock(loaded: Manifest, block: number): Promise<DocTuple[]> {
  const cached = docBlocks.get(block);
  if (cached) return cached;
  let promise = docPromises.get(block);
  if (!promise) {
    promise = fetchJson<DocTuple[]>(buildAsset(loaded, `d/${block}.json`), `d/${block}.json`).then(
      (docs) => {
        docBlocks.set(block, docs);
        return docs;
      },
    );
    promise.catch(() => docPromises.delete(block));
    docPromises.set(block, promise);
  }
  return promise;
}

/** Ids of every line a character speaks; empty for a slug the index does not know. */
async function loadSpeakerIds(loaded: Manifest, slug: string): Promise<number[]> {
  if (!loaded.characters.some(([known]) => known === slug)) return [];
  let promise = speakerIds.get(slug);
  if (!promise) {
    promise = fetchJson<number[]>(buildAsset(loaded, `w/${slug}.json`), `w/${slug}.json`)
      .then(decodeIds)
      .catch((cause: unknown) => {
        speakerIds.delete(slug);
        throw cause;
      });
    speakerIds.set(slug, promise);
  }
  return promise;
}

/** Folds a raw string the way the index did, so highlighting can match what retrieval matched. */
export function encodeSearchTerms(value: string): string[] {
  if (!encoder) return [];
  return [...new Set(encoder.encode(value))].filter(Boolean);
}

async function loadFuzzy(loaded: Manifest): Promise<FuzzyArtifact | null> {
  if (loaded.fuzzyTerms === 0) return null;
  if (fuzzy) return fuzzy;
  if (!fuzzyPromise) {
    fuzzyPromise = fetchJson<FuzzyArtifact>(buildAsset(loaded, 'fuzzy.json'), 'fuzzy.json')
      .then((data) => (fuzzy = data))
      .catch((cause: unknown) => {
        fuzzyPromise = null;
        throw cause;
      });
  }
  return fuzzyPromise;
}

/** Space-padded 3-grams, matching the artifact builder so overlap scores line up. */
function trigramsOf(term: string): Set<string> {
  const padded = `  ${term} `;
  const grams = new Set<string>();
  for (let i = 0; i < padded.length - 2; i += 1) grams.add(padded.slice(i, i + 3));
  return grams;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j += 1) {
    let prev = dp[0]!;
    dp[0] = j;
    for (let i = 1; i <= a.length; i += 1) {
      const tmp = dp[i]!;
      dp[i] = Math.min(dp[i]! + 1, dp[i - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[a.length]!;
}

/** Nearest vocabulary term by trigram overlap, tie-broken by edit distance and commonness. */
function correctTerm(fz: FuzzyArtifact, quotes: number, term: string): string | null {
  const queryGrams = trigramsOf(term);
  const shared = new Map<number, number>();
  for (const gram of queryGrams) {
    const list = fz.grams[gram];
    if (!list) continue;
    for (const idx of list) shared.set(idx, (shared.get(idx) ?? 0) + 1);
  }

  let best: string | null = null;
  let bestScore = -Infinity;
  for (const [idx, overlap] of shared) {
    const candidate = fz.terms[idx]!;
    if (Math.abs(candidate.length - term.length) > 3) continue;
    const dice = (2 * overlap) / (queryGrams.size + trigramsOf(candidate).size);
    if (dice < 0.3) continue;
    if (editDistance(term, candidate) > 2) continue;
    const score = dice + (fz.freq[idx]! / quotes) * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/** Returns corrected terms only if at least one term changed; null means nothing to retry. */
async function correctTerms(loaded: Manifest, terms: string[]): Promise<string[] | null> {
  const fz = await loadFuzzy(loaded).catch(() => null);
  if (!fz) return null;
  let changed = false;
  const corrected = terms.map((term) => {
    if (fz.terms.includes(term)) return term;
    const fix = correctTerm(fz, loaded.quotes, term);
    if (fix && fix !== term) changed = true;
    return fix ?? term;
  });
  return changed ? corrected : null;
}

async function ensureShards(loaded: Manifest, terms: string[]): Promise<void> {
  const wanted = new Set<number>();
  for (const term of terms) {
    const shard = shardFor(loaded.routes, term);
    if (shard !== null && !loadedShards.has(shard)) wanted.add(shard);
  }
  if (wanted.size > 0) await Promise.all([...wanted].map((shard) => loadShard(loaded, shard)));
}

let episodeRanges: EpisodeRange[] | null = null;

/** The quote ids each episode covers; quotes are indexed in episode order. */
function rangesOf(loaded: Manifest): EpisodeRange[] {
  if (episodeRanges) return episodeRanges;
  let start = 0;
  episodeRanges = loaded.episodes.map(([, , season, , count]) => {
    const range = { season, start, end: start + count };
    start = range.end;
    return range;
  });
  return episodeRanges;
}

const ENTITY_LIMIT = 3;

/** Ranks a name against a raw query: exact > prefix > word-start > substring. */
function nameScore(name: string, query: string): number {
  const lower = name.toLowerCase();
  if (lower === query) return 4;
  if (lower.startsWith(query)) return 3;
  if (lower.split(/\s+/).some((word) => word.startsWith(query))) return 2;
  if (lower.includes(query)) return 1;
  return 0;
}

function matchEntities(
  loaded: Manifest,
  rawQuery: string,
): {
  characters: EntityResult[];
  episodes: EntityResult[];
} {
  const query = rawQuery.trim().toLowerCase();
  if (query.length < 2) return { characters: [], episodes: [] };

  const characters = loaded.characters
    .map(([slug, name, appearances]) => ({
      slug,
      name,
      appearances,
      score: nameScore(name, query),
    }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || b.appearances - a.appearances)
    .slice(0, ENTITY_LIMIT)
    .map<EntityResult>((c) => ({
      kind: 'character',
      href: `/characters/${c.slug}`,
      title: c.name,
      meta: `${formatCount(c.appearances)} lines`,
    }));

  const episodes = loaded.episodes
    .map(([slug, title, seasonNumber, episodeNumber]) => ({
      slug,
      title,
      seasonNumber,
      episodeNumber,
      score: nameScore(title, query),
    }))
    .filter((e) => e.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
    )
    .slice(0, ENTITY_LIMIT)
    .map<EntityResult>((e) => ({
      kind: 'episode',
      href: `/episode/${e.slug}`,
      title: e.title,
      meta: `S${e.seasonNumber}E${e.episodeNumber}`,
    }));

  return { characters, episodes };
}

/** Every quote id matching the text, best first, with the words that produced the match. */
async function matchText(
  loaded: Manifest,
  query: string,
): Promise<{ ids: number[]; words: QueryWord[] }> {
  if (!encoder || !index) return { ids: [], words: [] };
  const terms = [...new Set(encoder.encode(query))].filter(Boolean);
  const words = query
    .split(WORD_BOUNDARY)
    .map((word) => ({ word: plainWord(word), terms: encodeSearchTerms(word) }))
    .filter(({ terms }) => terms.length > 0);
  if (terms.length === 0) return { ids: [], words };

  const attempt = (text: string, words: number): number[] => {
    const exact = index!.search(text, { limit: loaded.quotes }) as number[];
    if (exact.length > 0 || words < 2) return exact;
    return index!.search(text, { limit: SUGGEST_LIMIT, suggest: true }) as number[];
  };

  await ensureShards(loaded, terms);
  const ids = attempt(query, terms.length);
  if (ids.length > 0) return { ids, words };

  const corrected = await correctTerms(loaded, terms);
  if (!corrected) return { ids, words };
  await ensureShards(loaded, corrected);
  const retried = attempt(corrected.join(' '), corrected.length);
  return retried.length > 0
    ? { ids: retried, words: corrected.map((term) => ({ word: '', terms: [term] })) }
    : { ids, words };
}

/** Lines each of the cast speaks, among `allowed` or, when null, all of them. */
async function countByCast(
  loaded: Manifest,
  allowed: Set<number> | null,
  season: number | undefined,
): Promise<Record<string, number>> {
  const counts = await Promise.all(
    cast.value.map(async ({ slug }) => {
      const spoken = await loadSpeakerIds(loaded, slug);
      const shared = allowed ? spoken.filter((id) => allowed.has(id)) : spoken;
      const kept = season ? filterBySeason(shared, rangesOf(loaded), season) : shared;
      return [slug, kept.length] as const;
    }),
  );
  return Object.fromEntries(counts);
}

async function runSearch(
  query: string,
  { limit, who, season, countSpeakers }: QuoteSearchOptions & { limit: number },
): Promise<QuoteSearchResponse> {
  const loaded = await loadManifest();
  const entities = matchEntities(loaded, query);
  const ranges = rangesOf(loaded);

  const hasText = query.trim().length > 0;
  const text = hasText ? await matchText(loaded, query) : { ids: [], words: [] };
  const speakerCounts = countSpeakers
    ? await countByCast(loaded, hasText ? new Set(text.ids) : null, season)
    : {};
  let matches = text.ids;
  if (who) {
    const spoken = await loadSpeakerIds(loaded, who);
    if (hasText) {
      const allowed = new Set(spoken);
      matches = matches.filter((id) => allowed.has(id));
    } else {
      matches = spoken;
    }
  }
  const seasonCounts = countBySeason(matches, ranges);
  if (season) matches = filterBySeason(matches, ranges, season);
  const total = matches.length;

  const docAt = (docId: number): DocTuple | undefined => {
    if (docId < 0 || docId >= loaded.quotes) return undefined;
    return docBlocks.get(Math.floor(docId / loaded.docBlock))?.[docId % loaded.docBlock];
  };
  const loadDocs = async (wanted: number[]) => {
    const blocks = new Set(
      wanted
        .filter((id) => id >= 0 && id < loaded.quotes)
        .map((id) => Math.floor(id / loaded.docBlock)),
    );
    await Promise.all([...blocks].map((block) => loadDocBlock(loaded, block)));
  };

  // A corrected query has no spelling of its own to compare with.
  const spelled = text.words.every(({ word }) => word !== '');
  if (hasText && spelled) {
    const pool = matches.slice(0, RANK_POOL);
    await loadDocs(pool);
    const ranked = rankByCloseness(pool, (id) => docAt(id)?.[4] ?? '', plainWords(query));
    matches = [...ranked, ...matches.slice(RANK_POOL)];
  }

  const ids = matches.slice(0, limit);
  await loadDocs(ids.flatMap((id) => [id - CONTEXT_LINES, id, id + CONTEXT_LINES]));

  const quotesPerMinute = loaded.quotes / (loaded.episodes.length * AVG_EPISODE_MINUTES);
  const lineAt = (id: number): QuoteLine => {
    const [episodeIndex, sceneIndex, quoteIndex, speakerIndex, text] = docAt(id)!;
    const name = loaded.speakers[speakerIndex] ?? '';
    const option = optionByName.value.get(name);
    return {
      id,
      speaker: option && option.lines >= FIRST_NAME_LINES ? option.label : name,
      color: option?.color,
      text,
      href: `/episode/${loaded.episodes[episodeIndex]![0]}#q-${sceneIndex}-${quoteIndex}`,
    };
  };

  const results = ids.map<QuoteSearchResult>((id) => {
    const [, episodeTitle, seasonNumber, episodeNumber] = loaded.episodes[docAt(id)![0]]!;
    return { ...lineAt(id), episodeTitle, seasonNumber, episodeNumber };
  });

  const matched = new Set(matches);
  const sceneOf = (id: number) => docAt(id)?.slice(0, 2).join('-');
  const passages = toPassages(ids, CONTEXT_LINES, sceneOf).map<Passage>((covered) => {
    const id = covered[0]!;
    const episodeIndex = docAt(id)![0];
    const [episodeSlug, episodeTitle, seasonNumber, episodeNumber] = loaded.episodes[episodeIndex]!;
    return {
      id,
      episodeSlug,
      episodeTitle,
      seasonNumber,
      episodeNumber,
      minutesIn: Math.round((id - ranges[episodeIndex]!.start) / quotesPerMinute),
      lines: covered.map((line) => ({ ...lineAt(line), hit: matched.has(line) })),
    };
  });

  return {
    results,
    passages,
    total,
    seasonCounts,
    speakerCounts,
    ...entities,
    words: text.words,
    stale: false,
  };
}

/** Searches again on the new index when a deployment replaced the one this tab had loaded. */
async function runSearchAcrossDeploys(
  query: string,
  options: QuoteSearchOptions & { limit: number },
): Promise<QuoteSearchResponse> {
  try {
    return await runSearch(query, options);
  } catch (cause) {
    if (!(cause instanceof MissingAssetError) || !(await dropOutdatedIndex())) throw cause;
    return runSearch(query, options);
  }
}

const EMPTY: QuoteSearchResponse = {
  results: [],
  passages: [],
  total: 0,
  seasonCounts: {},
  speakerCounts: {},
  characters: [],
  episodes: [],
  words: [],
  stale: false,
};

export function useQuoteSearch() {
  base = useRuntimeConfig().app.baseURL || '/';

  const pending = ref(false);
  const error = ref<string | null>(null);
  let latest = 0;

  async function load(): Promise<void> {
    if (import.meta.server) return;
    const token = (latest += 1);
    pending.value = true;
    error.value = null;
    try {
      await loadManifest();
    } catch (cause) {
      if (token === latest) error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (token === latest) pending.value = false;
    }
  }

  async function search(
    query: string,
    options: QuoteSearchOptions = {},
  ): Promise<QuoteSearchResponse> {
    if (import.meta.server || (query.trim().length === 0 && !options.who)) return EMPTY;
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const token = (latest += 1);
    pending.value = true;
    error.value = null;
    try {
      const response = await runSearchAcrossDeploys(query, { ...options, limit });
      if (token !== latest) return { ...EMPTY, stale: true };
      return response;
    } catch (cause) {
      if (token !== latest) return { ...EMPTY, stale: true };
      error.value = cause instanceof Error ? cause.message : String(cause);
      return EMPTY;
    } finally {
      if (token === latest) pending.value = false;
    }
  }

  return {
    ready,
    pending: readonly(pending),
    error: readonly(error),
    totalQuotes,
    speakerOptions,
    cast,
    load,
    search,
  };
}
