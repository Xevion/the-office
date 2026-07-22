import { computed, readonly, ref } from 'vue';
import type { Encoder, Index } from 'flexsearch';
import { formatCount } from '@/lib/utils';

export interface ContextLine {
  speaker: string;
  text: string;
}

export interface QuoteSearchResult {
  id: number;
  episodeSlug: string;
  episodeTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  sceneIndex: number;
  quoteIndex: number;
  speaker: string;
  text: string;
  href: string;
  /** Rough minutes into the episode, estimated from the line's position and dialogue density. */
  minutesIn: number;
  before: ContextLine[];
  after: ContextLine[];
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
  characters: EntityResult[];
  episodes: EntityResult[];
  /** Encoded query terms, the only form that can be compared against encoded quote tokens. */
  terms: string[];
  /** True when a newer query started before this one resolved; the caller must discard it. */
  stale: boolean;
}

export interface QuoteSearchOptions {
  limit?: number;
}

type EpisodeTuple = [string, string, number, number, number];
type CharacterTuple = [string, string, number];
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
const MAX_LIMIT = 100;
const CONTEXT_LINES = 2;
/** Rough series-wide dialogue pace, used to turn a line's index into an estimated timestamp. */
const AVG_EPISODE_MINUTES = 22;

const manifest = ref<Manifest | null>(null);
const ready = computed(() => manifest.value !== null);
const totalQuotes = computed(() => manifest.value?.quotes ?? 0);

let base = '/';
let manifestPromise: Promise<Manifest> | null = null;
let encoder: Encoder | null = null;
let index: Index | null = null;
const loadedShards = new Set<number>();
const shardPromises = new Map<number, Promise<void>>();
const docBlocks = new Map<number, DocTuple[]>();
const docPromises = new Map<number, Promise<DocTuple[]>>();
let fuzzy: FuzzyArtifact | null = null;
let fuzzyPromise: Promise<FuzzyArtifact> | null = null;

function root(): string {
  return `${base.endsWith('/') ? base : `${base}/`}_search/`;
}

async function fetchJson<T>(url: string, label: string): Promise<T> {
  const response = await fetch(url);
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
    docPromises.set(block, promise);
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

let episodeBaseIds: number[] | null = null;

/** Global id of each episode's first quote; quotes are indexed in episode order. */
function episodeBases(loaded: Manifest): number[] {
  if (episodeBaseIds) return episodeBaseIds;
  const bases = new Array<number>(loaded.episodes.length);
  let running = 0;
  for (let i = 0; i < loaded.episodes.length; i += 1) {
    bases[i] = running;
    running += loaded.episodes[i]![4];
  }
  episodeBaseIds = bases;
  return bases;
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

async function runSearch(query: string, limit: number): Promise<QuoteSearchResponse> {
  const loaded = await loadManifest();
  const entities = matchEntities(loaded, query);
  const empty = { results: [], ...entities, terms: [] as string[], stale: false };
  if (!encoder || !index) return empty;

  const terms = [...new Set(encoder.encode(query))].filter(Boolean);
  if (terms.length === 0) return empty;

  await ensureShards(loaded, terms);
  let effectiveTerms = terms;
  let ids = index.search(query, { limit }) as number[];
  if (ids.length === 0 && terms.length > 1) {
    ids = index.search(query, { limit, suggest: true }) as number[];
  }

  if (ids.length === 0) {
    const corrected = await correctTerms(loaded, terms);
    if (corrected) {
      await ensureShards(loaded, corrected);
      const retry = corrected.join(' ');
      ids = index.search(retry, { limit }) as number[];
      if (ids.length === 0 && corrected.length > 1) {
        ids = index.search(retry, { limit, suggest: true }) as number[];
      }
      if (ids.length > 0) effectiveTerms = corrected;
    }
  }
  if (ids.length === 0) return { ...empty, ...entities, terms: effectiveTerms };

  const bases = episodeBases(loaded);
  const quotesPerMinute = loaded.quotes / (loaded.episodes.length * AVG_EPISODE_MINUTES);

  const blocks = new Set<number>();
  for (const id of ids) {
    for (let n = id - CONTEXT_LINES; n <= id + CONTEXT_LINES; n += 1) {
      if (n < 0 || n >= loaded.quotes) continue;
      blocks.add(Math.floor(n / loaded.docBlock));
    }
  }
  await Promise.all([...blocks].map((block) => loadDocBlock(loaded, block)));

  const docAt = (docId: number): DocTuple | undefined => {
    if (docId < 0 || docId >= loaded.quotes) return undefined;
    return docBlocks.get(Math.floor(docId / loaded.docBlock))?.[docId % loaded.docBlock];
  };

  /** Walks away from `id` one step at a time, stopping at the first doc outside the same scene. */
  const collectContext = (
    id: number,
    episodeIndex: number,
    sceneIndex: number,
    direction: -1 | 1,
  ): ContextLine[] => {
    const lines: ContextLine[] = [];
    for (let step = 1; step <= CONTEXT_LINES; step += 1) {
      const neighbor = docAt(id + direction * step);
      if (!neighbor) break;
      const [nEpisodeIndex, nSceneIndex, , nSpeakerIndex, nText] = neighbor;
      if (nEpisodeIndex !== episodeIndex || nSceneIndex !== sceneIndex) break;
      lines.push({ speaker: loaded.speakers[nSpeakerIndex] ?? '', text: nText });
    }
    return lines;
  };

  const results = ids.flatMap<QuoteSearchResult>((id) => {
    const doc = docAt(id);
    if (!doc) return [];
    const [episodeIndex, sceneIndex, quoteIndex, speakerIndex, text] = doc;
    const episode = loaded.episodes[episodeIndex];
    if (!episode) return [];
    const minutesIn = Math.round((id - bases[episodeIndex]!) / quotesPerMinute);
    return [
      {
        id,
        episodeSlug: episode[0],
        episodeTitle: episode[1],
        seasonNumber: episode[2],
        episodeNumber: episode[3],
        sceneIndex,
        quoteIndex,
        speaker: loaded.speakers[speakerIndex] ?? '',
        text,
        minutesIn,
        href: `/episode/${episode[0]}#q-${sceneIndex}-${quoteIndex}`,
        before: collectContext(id, episodeIndex, sceneIndex, -1).reverse(),
        after: collectContext(id, episodeIndex, sceneIndex, 1),
      },
    ];
  });

  return { results, ...entities, terms: effectiveTerms, stale: false };
}

const EMPTY: QuoteSearchResponse = {
  results: [],
  characters: [],
  episodes: [],
  terms: [],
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
    if (import.meta.server || query.trim().length === 0) return EMPTY;
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const token = (latest += 1);
    pending.value = true;
    error.value = null;
    try {
      const response = await runSearch(query, limit);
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
    load,
    search,
  };
}
