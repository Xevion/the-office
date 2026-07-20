import { computed, readonly, ref } from 'vue';
import type { Encoder, Index } from 'flexsearch';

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
}

export interface QuoteSearchOptions {
  limit?: number;
}

type EpisodeTuple = [string, string, number, number, number];
type DocTuple = [number, number, number, number, string];

interface Manifest {
  format: number;
  quotes: number;
  docBlock: number;
  docBlocks: number;
  termShards: number;
  config: { tokenize: 'strict'; resolution: number; encoder: 'Normalize' };
  speakers: string[];
  episodes: EpisodeTuple[];
  routes: Record<string, number>;
}

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

const manifest = ref<Manifest | null>(null);
const pending = ref(false);
const error = ref<string | null>(null);
const ready = computed(() => manifest.value !== null);
const totalQuotes = computed(() => manifest.value?.quotes ?? 0);

let base = '/';
let manifestPromise: Promise<Manifest> | null = null;
let encoder: Encoder | null = null;
let index: Index | null = null;
const termEntries: unknown[] = [];
const loadedShards = new Set<number>();
const shardPromises = new Map<number, Promise<void>>();
const docBlocks = new Map<number, DocTuple[]>();
const docPromises = new Map<number, Promise<DocTuple[]>>();

function asset(path: string): string {
  return `${base.endsWith('/') ? base : `${base}/`}_search/${path}`;
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(asset(path));
  if (!response.ok) {
    throw new Error(
      `Search asset ${path} unavailable (${response.status}). Run a build to generate it.`,
    );
  }
  return (await response.json()) as T;
}

async function loadManifest(): Promise<Manifest> {
  if (manifest.value) return manifest.value;
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const [loaded, flexsearch] = await Promise.all([
        fetchJson<Manifest>('manifest.json'),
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

async function loadShard(shard: number): Promise<void> {
  if (loadedShards.has(shard)) return;
  let promise = shardPromises.get(shard);
  if (!promise) {
    promise = fetchJson<unknown[]>(`t/${shard}.json`).then((entries) => {
      termEntries.push(...entries);
      loadedShards.add(shard);
    });
    shardPromises.set(shard, promise);
  }
  await promise;
}

async function loadDocBlock(block: number): Promise<DocTuple[]> {
  const cached = docBlocks.get(block);
  if (cached) return cached;
  let promise = docPromises.get(block);
  if (!promise) {
    promise = fetchJson<DocTuple[]>(`d/${block}.json`).then((docs) => {
      docBlocks.set(block, docs);
      return docs;
    });
    docPromises.set(block, promise);
  }
  return promise;
}

async function runSearch(query: string, limit: number): Promise<QuoteSearchResult[]> {
  const loaded = await loadManifest();
  if (!encoder || !index) return [];

  const terms = [...new Set(encoder.encode(query))];
  if (terms.length === 0) return [];

  const wanted = new Set<number>();
  for (const term of terms) {
    const shard = shardFor(loaded.routes, term);
    if (shard === null) return [];
    if (!loadedShards.has(shard)) wanted.add(shard);
  }
  if (wanted.size > 0) {
    await Promise.all([...wanted].map(loadShard));
    index.import('1.map', JSON.stringify(termEntries));
  }

  let ids = index.search(query, { limit }) as number[];
  if (ids.length === 0 && terms.length > 1) {
    ids = index.search(query, { limit, suggest: true }) as number[];
  }
  if (ids.length === 0) return [];

  const blocks = new Set(ids.map((id) => Math.floor(id / loaded.docBlock)));
  await Promise.all([...blocks].map(loadDocBlock));

  return ids.flatMap<QuoteSearchResult>((id) => {
    const doc = docBlocks.get(Math.floor(id / loaded.docBlock))?.[id % loaded.docBlock];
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
      },
    ];
  });
}

export function useQuoteSearch() {
  base = useRuntimeConfig().app.baseURL || '/';

  async function load(): Promise<void> {
    if (import.meta.server) return;
    pending.value = true;
    error.value = null;
    try {
      await loadManifest();
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      pending.value = false;
    }
  }

  async function search(
    query: string,
    options: QuoteSearchOptions = {},
  ): Promise<QuoteSearchResult[]> {
    if (import.meta.server || query.trim().length === 0) return [];
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    pending.value = true;
    error.value = null;
    try {
      return await runSearch(query, limit);
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause);
      return [];
    } finally {
      pending.value = false;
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
