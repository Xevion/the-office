import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type {
  CharacterAppearances,
  CharacterDetail,
  CharacterEpisodeAppearance,
  CharacterListEntry,
  CharacterProfile,
  Episode,
  EpisodeDetail,
  EpisodeListItem,
  EpisodeNeighbor,
  Scene,
  SeasonDetail,
  SeasonListItem,
  SiteStats,
} from '@/types';

interface EpisodeSummary {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  characters: CharacterAppearances;
}

type EpisodeFile = EpisodeSummary & { scenes: Scene[] };

interface CharacterRecord {
  name: string;
  summary: string;
  actor: string;
  appearances: number;
}

interface EpisodeAddress {
  season: number;
  episode: number;
}

/** Kept in sync with slugify() in app/lib/utils.ts; this module must stay dependency-free so
 * nuxt.config.ts can import it under jiti. */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ /g, '-')
    .replace(/[^\w-]+/g, '');
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

let publicRootCache: string | undefined;

function publicRoot(): string {
  if (publicRootCache) return publicRootCache;
  let dir = process.cwd();
  for (;;) {
    for (const candidate of [join(dir, 'public'), join(dir, '.output', 'public')]) {
      if (existsSync(join(candidate, 'json', 'episodes.json'))) {
        publicRootCache = candidate;
        return candidate;
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`Unable to locate public/json starting from ${process.cwd()}`);
}

function jsonPath(...segments: string[]): string {
  return resolve(publicRoot(), 'json', ...segments);
}

function readJson<T>(absPath: string): T | null {
  try {
    return JSON.parse(readFileSync(absPath, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

let manifestCache: (EpisodeSummary | null)[][] | undefined;

function manifest(): (EpisodeSummary | null)[][] {
  if (!manifestCache) {
    const seasons = readJson<(EpisodeSummary | null)[][]>(jsonPath('episodes.json'));
    if (!seasons) throw new Error('episodes.json is missing');
    manifestCache = seasons;
  }
  return manifestCache;
}

function toListItem(summary: EpisodeSummary): EpisodeListItem {
  return {
    seasonNumber: summary.seasonNumber,
    episodeNumber: summary.episodeNumber,
    slug: slugify(summary.title),
    title: summary.title,
    description: summary.description,
  };
}

let episodeListCache: EpisodeListItem[] | undefined;

export function getEpisodeList(): EpisodeListItem[] {
  if (!episodeListCache) {
    episodeListCache = manifest()
      .flat()
      .filter((entry): entry is EpisodeSummary => entry !== null)
      .map(toListItem);
  }
  return episodeListCache;
}

let slugIndexCache: Map<string, EpisodeAddress> | undefined;

function slugIndex(): Map<string, EpisodeAddress> {
  if (!slugIndexCache) {
    const index = new Map<string, EpisodeAddress>();
    for (const item of getEpisodeList()) {
      if (index.has(item.slug)) {
        throw new Error(`Duplicate episode slug "${item.slug}" from title "${item.title}"`);
      }
      index.set(item.slug, { season: item.seasonNumber, episode: item.episodeNumber });
    }
    slugIndexCache = index;
  }
  return slugIndexCache;
}

let seasonsCache: SeasonListItem[] | undefined;

export function getSeasons(): SeasonListItem[] {
  if (!seasonsCache) {
    seasonsCache = manifest().map((season, index) => {
      const episodes = season.filter((entry): entry is EpisodeSummary => entry !== null);
      return {
        seasonNumber: index + 1,
        episodeCount: episodes.length,
        firstEpisode: episodes.length > 0 ? toListItem(episodes[0]!) : null,
      };
    });
  }
  return seasonsCache;
}

export function getSeason(seasonNumber: number): SeasonDetail | null {
  const seasons = manifest();
  if (!Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > seasons.length) {
    return null;
  }
  const episodes = seasons[seasonNumber - 1]!.filter(
    (entry): entry is EpisodeSummary => entry !== null,
  )
    .map(toListItem)
    .sort((a, b) => a.episodeNumber - b.episodeNumber);
  return { seasonNumber, episodeCount: episodes.length, episodes };
}

let charactersRecordCache: Record<string, CharacterRecord> | undefined;

function charactersRecord(): Record<string, CharacterRecord> {
  if (!charactersRecordCache) {
    const record = readJson<Record<string, CharacterRecord>>(jsonPath('characters.json'));
    if (!record) throw new Error('characters.json is missing');
    charactersRecordCache = record;
  }
  return charactersRecordCache;
}

let portraitSlugsCache: Set<string> | undefined;

function portraitSlugs(): Set<string> {
  if (!portraitSlugsCache) {
    const entries = readdirSync(resolve(publicRoot(), 'img'), { withFileTypes: true });
    portraitSlugsCache = new Set(
      entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
    );
  }
  return portraitSlugsCache;
}

function toListEntry(slug: string, record: CharacterRecord): CharacterListEntry {
  return {
    slug,
    name: record.name,
    actor: record.actor,
    appearances: record.appearances,
    hasPortrait: portraitSlugs().has(slug),
  };
}

let charactersCache: CharacterListEntry[] | undefined;

export function getCharacters(): CharacterListEntry[] {
  if (!charactersCache) {
    charactersCache = Object.entries(charactersRecord())
      .map(([slug, record]) => toListEntry(slug, record))
      .sort((a, b) => b.appearances - a.appearances || a.name.localeCompare(b.name));
  }
  return charactersCache;
}

function neighbor(item: EpisodeListItem | undefined): EpisodeNeighbor | null {
  if (!item) return null;
  return {
    slug: item.slug,
    title: item.title,
    seasonNumber: item.seasonNumber,
    episodeNumber: item.episodeNumber,
  };
}

function buildSpeakerIndex(scenes: Scene[]): Record<string, string> {
  const characters = charactersRecord();
  const index: Record<string, string> = {};
  for (const scene of scenes) {
    for (const quote of scene.quotes) {
      if (quote.isAnnotated) continue;
      const record = characters[quote.character];
      if (record) index[quote.character] = record.name;
    }
  }
  return index;
}

function buildDetail(address: EpisodeAddress): EpisodeDetail | null {
  const file = readJson<EpisodeFile>(jsonPath(pad(address.season), `${pad(address.episode)}.json`));
  if (!file) return null;

  const list = getEpisodeList();
  const position = list.findIndex(
    (item) => item.seasonNumber === address.season && item.episodeNumber === address.episode,
  );

  const episode: Episode = {
    ...toListItem(file),
    characters: file.characters,
    scenes: file.scenes,
  };

  return {
    episode,
    previous: position > 0 ? neighbor(list[position - 1]) : null,
    next: position >= 0 ? neighbor(list[position + 1]) : null,
    speakerIndex: buildSpeakerIndex(file.scenes),
  };
}

export function getEpisodeBySlug(slug: string): EpisodeDetail | null {
  const address = slugIndex().get(slug);
  return address ? buildDetail(address) : null;
}

export function getEpisodeByNumber(
  seasonNumber: number,
  episodeNumber: number,
): EpisodeDetail | null {
  const known = getEpisodeList().some(
    (item) => item.seasonNumber === seasonNumber && item.episodeNumber === episodeNumber,
  );
  if (!known) return null;
  return buildDetail({ season: seasonNumber, episode: episodeNumber });
}

export function getCharacter(slug: string): CharacterDetail | null {
  const fallback = charactersRecord()[slug];
  const record = readJson<CharacterRecord>(jsonPath('character', `${slug}.json`)) ?? fallback;
  if (!record) return null;

  const character: CharacterProfile = {
    ...toListEntry(slug, record),
    summary: record.summary,
  };

  const episodes: CharacterEpisodeAppearance[] = manifest()
    .flat()
    .filter((entry): entry is EpisodeSummary => entry !== null)
    .filter((entry) => slug in entry.characters)
    .map((entry) => ({
      slug: slugify(entry.title),
      title: entry.title,
      seasonNumber: entry.seasonNumber,
      episodeNumber: entry.episodeNumber,
      appearances: entry.characters[slug]!.appearances,
    }))
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);

  return { character, episodes };
}

let statsCache: SiteStats | undefined;

export function getStats(): SiteStats {
  if (!statsCache) {
    const quotes = getEpisodeList().reduce((total, item) => {
      const file = readJson<EpisodeFile>(
        jsonPath(pad(item.seasonNumber), `${pad(item.episodeNumber)}.json`),
      );
      if (!file) return total;
      return total + file.scenes.reduce((sum, scene) => sum + scene.quotes.length, 0);
    }, 0);

    statsCache = {
      seasons: manifest().length,
      episodes: getEpisodeList().length,
      quotes,
      characters: Object.keys(charactersRecord()).length,
    };
  }
  return statsCache;
}

export function getPrerenderRoutes(): string[] {
  const seasons = getSeasons().map((season) => season.seasonNumber);
  const episodes = getEpisodeList().map((item) => item.slug);
  const characters = getCharacters().map((entry) => entry.slug);

  return [
    '/episodes',
    '/seasons',
    '/characters',
    ...seasons.map((n) => `/season/${n}`),
    ...episodes.map((slug) => `/episode/${slug}`),
    ...characters.map((slug) => `/characters/${slug}`),
    '/api/stats',
    '/api/seasons',
    '/api/episodes',
    '/api/characters',
    ...seasons.map((n) => `/api/seasons/${n}`),
    ...episodes.map((slug) => `/api/episodes/${slug}`),
    ...characters.map((slug) => `/api/characters/${slug}`),
  ];
}
