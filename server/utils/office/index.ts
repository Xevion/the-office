import { defaultDataDir, loadOfficeData } from './load';
import type { RawEpisode } from './load';
import {
  countCharacterLines,
  createCharacterView,
  createEpisodeView,
  episodeQuoteCount,
  memo,
  pickExchanges,
  slugify,
  toListEntry,
  toListItem,
  toSeasonEpisode,
} from './derive';
import type { CharacterView, EpisodeView } from './derive';
// Relative import: office/*.ts sits three levels under repo root, and this
// module is consumed under jiti before the @/ alias resolves.
import type {
  CharacterListEntry,
  EpisodeListItem,
  Exchange,
  HomeData,
  SeasonDetail,
  SeasonListItem,
  SiteStats,
} from '../../../app/types';

export type { CharacterView, EpisodeView } from './derive';

const HOME_EXCHANGES = 60;
const HOME_CAST = 12;

export interface Office {
  character(id: string): CharacterView | undefined;
  characters(): CharacterListEntry[];
  episode(key: string): EpisodeView | undefined;
  episodeBySlug(slug: string): EpisodeView | undefined;
  episodes(): EpisodeListItem[];
  exchanges(count: number): Exchange[];
  home(): HomeData;
  season(seasonNumber: number): SeasonDetail | undefined;
  seasons(): SeasonListItem[];
  stats(): SiteStats;
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/** Loads and validates data/ into the fluent Office selector surface. */
export function loadOffice(dataDir: string = defaultDataDir()): Office {
  const raw = loadOfficeData(dataDir);

  const episodeByKey = new Map(raw.episodes.map((episode) => [episode.key, episode]));

  const episodeSlugToKey = new Map<string, string>();
  for (const episode of raw.episodes) {
    const slug = slugify(episode.meta.title);
    if (episodeSlugToKey.has(slug)) {
      throw new Error(`Duplicate episode slug "${slug}" from title "${episode.meta.title}"`);
    }
    episodeSlugToKey.set(slug, episode.key);
  }

  const characterViewCache = new Map<string, CharacterView>();
  const episodeViewCache = new Map<string, EpisodeView>();

  function neighborsFor(episode: RawEpisode) {
    const index = raw.episodes.indexOf(episode);
    return {
      previous: index > 0 ? raw.episodes[index - 1] : undefined,
      next: index >= 0 && index < raw.episodes.length - 1 ? raw.episodes[index + 1] : undefined,
    };
  }

  function episodeView(episode: RawEpisode): EpisodeView {
    let view = episodeViewCache.get(episode.key);
    if (!view) {
      view = createEpisodeView(raw, episode, neighborsFor(episode));
      episodeViewCache.set(episode.key, view);
    }
    return view;
  }

  function character(id: string): CharacterView | undefined {
    if (!hasOwn(raw.characters, id)) return undefined;
    let view = characterViewCache.get(id);
    if (!view) {
      view = createCharacterView(raw, id);
      characterViewCache.set(id, view);
    }
    return view;
  }

  const characters = memo((): CharacterListEntry[] =>
    Object.entries(raw.characters)
      .map(([slug, profile]) =>
        toListEntry(raw.images, slug, profile, countCharacterLines(raw.episodes, slug)),
      )
      .sort((a, b) => b.appearances - a.appearances || a.name.localeCompare(b.name)),
  );

  function episode(key: string): EpisodeView | undefined {
    const rawEpisode = episodeByKey.get(key);
    return rawEpisode ? episodeView(rawEpisode) : undefined;
  }

  function episodeBySlug(slug: string): EpisodeView | undefined {
    const key = episodeSlugToKey.get(slug);
    return key ? episode(key) : undefined;
  }

  const episodes = memo((): EpisodeListItem[] => raw.episodes.map(toListItem));

  const seasons = memo((): SeasonListItem[] => {
    const bySeason = new Map<number, RawEpisode[]>();
    for (const ep of raw.episodes) {
      const list = bySeason.get(ep.meta.season) ?? [];
      list.push(ep);
      bySeason.set(ep.meta.season, list);
    }
    return [...bySeason.entries()]
      .sort(([a], [b]) => a - b)
      .map(([seasonNumber, seasonEpisodes]) => {
        const sorted = [...seasonEpisodes].sort((a, b) => a.meta.number - b.meta.number);
        return {
          seasonNumber,
          episodeCount: sorted.length,
          still: toSeasonEpisode(raw.images, sorted[0]!).still,
        };
      });
  });

  function season(seasonNumber: number): SeasonDetail | undefined {
    const seasonEpisodes = raw.episodes
      .filter((ep) => ep.meta.season === seasonNumber)
      .sort((a, b) => a.meta.number - b.meta.number)
      .map((ep) => toSeasonEpisode(raw.images, ep));
    if (seasonEpisodes.length === 0) return undefined;
    return { seasonNumber, episodeCount: seasonEpisodes.length, episodes: seasonEpisodes };
  }

  const stats = memo(
    (): SiteStats => ({
      seasons: seasons().length,
      episodes: raw.episodes.length,
      quotes: raw.episodes.reduce((total, ep) => total + episodeQuoteCount(ep), 0),
      characters: characters().length,
    }),
  );

  const exchanges = (count: number) => pickExchanges(raw.episodes.map(episodeView), count);

  const home = memo((): HomeData => {
    const cast = characters();
    return {
      stats: stats(),
      exchanges: exchanges(HOME_EXCHANGES),
      colors: Object.fromEntries(cast.flatMap(({ slug, color }) => (color ? [[slug, color]] : []))),
      cast: cast.slice(0, HOME_CAST),
      seasons: seasons(),
    };
  });

  return {
    character,
    characters,
    episode,
    episodeBySlug,
    episodes,
    exchanges,
    home,
    season,
    seasons,
    stats,
  };
}

let singleton: Office | undefined;

/** Process-wide accessor over the default data dir, parsed once and shared across API handlers. */
export function office(): Office {
  if (!singleton) singleton = loadOffice();
  return singleton;
}
