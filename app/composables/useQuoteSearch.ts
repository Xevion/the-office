import { computed, readonly, ref } from 'vue';
import type { Encoder, Index } from 'flexsearch';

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
  before: ContextLine[];
  after: ContextLine[];
}

export interface QuoteSearchResponse {
  results: QuoteSearchResult[];
  /** Encoded query terms, the only form that can be compared against encoded quote tokens. */
  terms: string[];
  /** True when a newer query started before this one resolved; the caller must discard it. */
  stale: boolean;
}

export interface QuoteSearchOptions {
  limit?: number;
}

type EpisodeTuple = [string, string, number, number, number];
type DocTuple = [number, number, number, number, string];

interface Manifest {
  format: number;
  build: string;
  quotes: number;
  docBlock: number;
  docBlocks: number;
  termShards: number;
  config: { tokenize: 'forward'; resolution: number; encoder: 'LatinAdvanced' };
  speakers: string[];
  episodes: EpisodeTuple[];
  routes: Record<string, number>;
}

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const CONTEXT_LINES = 2;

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

async function runSearch(query: string, limit: number): Promise<QuoteSearchResponse> {
  const loaded = await loadManifest();
  if (!encoder || !index) return { results: [], terms: [], stale: false };

  const terms = [...new Set(encoder.encode(query))].filter(Boolean);
  if (terms.length === 0) return { results: [], terms: [], stale: false };

  const wanted = new Set<number>();
  let routable = 0;
  for (const term of terms) {
    const shard = shardFor(loaded.routes, term);
    if (shard === null) continue;
    routable += 1;
    if (!loadedShards.has(shard)) wanted.add(shard);
  }
  if (routable === 0) return { results: [], terms, stale: false };
  if (wanted.size > 0) {
    await Promise.all([...wanted].map((shard) => loadShard(loaded, shard)));
  }

  let ids = index.search(query, { limit }) as number[];
  if (ids.length === 0 && terms.length > 1) {
    ids = index.search(query, { limit, suggest: true }) as number[];
  }
  if (ids.length === 0) return { results: [], terms, stale: false };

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
        href: `/episode/${episode[0]}#q-${sceneIndex}-${quoteIndex}`,
        before: collectContext(id, episodeIndex, sceneIndex, -1).reverse(),
        after: collectContext(id, episodeIndex, sceneIndex, 1),
      },
    ];
  });

  return { results, terms, stale: false };
}

const EMPTY: QuoteSearchResponse = { results: [], terms: [], stale: false };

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
