// Relative import: office/*.ts sits three levels under repo root, and this
// module is consumed under jiti before the @/ alias resolves.
import type {
  CharacterAppearances,
  CharacterDetail,
  CharacterEpisodeAppearance,
  CharacterListEntry,
  CharacterProfile,
  Companion,
  Direction,
  EpisodeDetail,
  EpisodeListItem,
  EpisodeNeighbor,
  Exchange,
  Quote,
  Scene,
  SeasonEpisode,
} from '../../../app/types';
import { isDirection, isLine, isSceneHeader } from './schema';
import type {
  CharacterProfileRecord,
  CharactersFile,
  DirectionRecord,
  JsonlRecord,
  LineRecord,
  SayRecord,
  SceneHeaderRecord,
} from './schema';
import { toImageRef } from './images';
import type { ImageMetaFile } from './images';
import { buildLabels, labelOf } from './labels';
import type { RawEpisode, RawOffice } from './load';

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ /g, '-')
    .replace(/[^\w-]+/g, '');
}

/** Lazily computes `compute()` once and caches the result for the life of the closure. */
export function memo<T>(compute: () => T): () => T {
  let cached: T | undefined;
  let has = false;
  return () => {
    if (!has) {
      cached = compute();
      has = true;
    }
    return cached as T;
  };
}

/** Flattens `say` back to the original dialogue text, restoring bracket syntax for acts. */
export function flattenSay(say: SayRecord): string {
  if (typeof say === 'string') return say;
  return say
    .map((segment) => (typeof segment === 'string' ? segment : `[${segment.act}]`))
    .join('');
}

export function whoSlugs(line: LineRecord): string[] {
  return typeof line.who === 'string' ? [line.who] : line.who;
}

/** Everyone who can speak, characters and minor speakers alike. */
export type People = Record<string, { name: string }>;

function nameOf(people: People, slug: string): string {
  return people[slug]?.name ?? slug;
}

/** Speakers around a line, used to decide whether naming its addressee adds anything. */
interface LineContext {
  sceneSpeakers: Set<string>;
  previous: LineRecord | undefined;
}

/** Addressee names, or undefined when a reader can already tell who the line is aimed at. */
function visibleAddressees(
  people: People,
  line: LineRecord,
  { sceneSpeakers, previous }: LineContext,
): string[] | undefined {
  if (line.to === undefined) return undefined;
  const targets = typeof line.to === 'string' ? [line.to] : line.to;
  if (targets.length === 1 && sceneSpeakers.has(targets[0]!)) {
    const answersPrevious = previous !== undefined && whoSlugs(previous).includes(targets[0]!);
    if (sceneSpeakers.size <= 2 || answersPrevious) return undefined;
  }
  return targets.map((slug) => nameOf(people, slug));
}

function lineToQuote(people: People, line: LineRecord, context: LineContext): Quote {
  const text = flattenSay(line.say);
  const to = visibleAddressees(people, line, context);
  const extras = {
    ...(line.mode && { mode: line.mode }),
    ...(line.manner && { manner: line.manner }),
    ...(to && { to }),
  };
  if (typeof line.who === 'string' && line.as === undefined) {
    return {
      isAnnotated: false,
      speaker: nameOf(people, line.who),
      text,
      character: line.who,
      ...extras,
    };
  }
  const slugs = whoSlugs(line);
  return {
    isAnnotated: true,
    speaker: line.as ?? slugs.map((slug) => nameOf(people, slug)).join(' and '),
    text,
    characters: Object.fromEntries(slugs.map((slug) => [slug, nameOf(people, slug)])),
    ...extras,
  };
}

/** Groups a jsonl record stream into `Scene[]`, carrying the header fields; deleted scenes are included. */
export function buildScenes(people: People, records: JsonlRecord[]): Scene[] {
  const groups: { header: SceneHeaderRecord; body: (LineRecord | DirectionRecord)[] }[] = [];
  for (const record of records) {
    if (isSceneHeader(record)) {
      groups.push({ header: record, body: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ header: { scene: 1 }, body: [] });
    groups[groups.length - 1]!.body.push(record);
  }

  return groups.map(({ header, body }) => {
    const sceneSpeakers = new Set(body.filter(isLine).flatMap(whoSlugs));
    let previous: LineRecord | undefined;
    const toEntry = (record: LineRecord | DirectionRecord): Quote | Direction => {
      if (isDirection(record)) return { direction: record.act };
      const quote = lineToQuote(people, record, { sceneSpeakers, previous });
      previous = record;
      return quote;
    };
    return {
      number: header.scene,
      ...(header.deleted !== undefined && { deleted: header.deleted }),
      ...(header.rerun && { rerun: true as const }),
      ...(header.loc !== undefined && { loc: header.loc }),
      entries: body.map(toEntry),
    };
  });
}

/** The spoken lines of each scene, without its header. */
function sceneLines(records: JsonlRecord[]): LineRecord[][] {
  const scenes: LineRecord[][] = [[]];
  for (const record of records) {
    if (isSceneHeader(record)) scenes.push([]);
    else if (isLine(record)) scenes[scenes.length - 1]!.push(record);
  }
  return scenes;
}

/** Speaker slug -> hand-picked hue, for episode speakers whose profile defines one. */
export function buildColorIndex(
  characters: CharactersFile,
  episode: RawEpisode,
): Record<string, string> {
  const index: Record<string, string> = {};
  for (const record of episode.records) {
    if (!isLine(record)) continue;
    for (const slug of whoSlugs(record)) {
      const color = characters[slug]?.color;
      if (color) index[slug] = color;
    }
  }
  return index;
}

export function episodeQuoteCount(episode: RawEpisode): number {
  return episode.records.filter(isLine).length;
}

function countCharacterLinesInEpisode(episode: RawEpisode, slug: string): number {
  let count = 0;
  for (const record of episode.records) {
    if (!isLine(record)) continue;
    if (whoSlugs(record).includes(slug)) count += 1;
  }
  return count;
}

export function countCharacterLines(episodes: RawEpisode[], slug: string): number {
  return episodes.reduce(
    (total, episode) => total + countCharacterLinesInEpisode(episode, slug),
    0,
  );
}

/** Legacy episode character list: filtered to main/recurring, counted per-episode. */
export function episodeAppearances(
  characters: CharactersFile,
  episode: RawEpisode,
): CharacterAppearances {
  const counts = new Map<string, number>();
  for (const record of episode.records) {
    if (!isLine(record)) continue;
    for (const slug of whoSlugs(record)) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }
  const result: CharacterAppearances = {};
  for (const [slug, count] of counts) {
    const profile = characters[slug];
    if (!profile || (profile.type !== 'main' && profile.type !== 'recurring')) continue;
    result[slug] = { name: profile.name, appearances: count };
  }
  return result;
}

export function buildSpeakerIndex(
  characters: CharactersFile,
  episode: RawEpisode,
): Record<string, string> {
  const index: Record<string, string> = {};
  for (const record of episode.records) {
    if (!isLine(record)) continue;
    for (const slug of whoSlugs(record)) {
      const profile = characters[slug];
      if (profile) index[slug] = profile.name;
    }
  }
  return index;
}

export function toListItem(episode: RawEpisode): EpisodeListItem {
  return {
    seasonNumber: episode.meta.season,
    episodeNumber: episode.meta.number,
    slug: slugify(episode.meta.title),
    title: episode.meta.title,
  };
}

export function toSeasonEpisode(images: ImageMetaFile, episode: RawEpisode): SeasonEpisode {
  return {
    ...toListItem(episode),
    description: episode.meta.description,
    still: toImageRef(images, `/episodes/${episode.key}.jpg`),
  };
}

function toNeighbor(episode: RawEpisode | undefined): EpisodeNeighbor | null {
  if (!episode) return null;
  const item = toListItem(episode);
  return {
    slug: item.slug,
    title: item.title,
    seasonNumber: item.seasonNumber,
    episodeNumber: item.episodeNumber,
  };
}

export function toListEntry(
  images: ImageMetaFile,
  slug: string,
  profile: CharacterProfileRecord,
  appearances: number,
): CharacterListEntry {
  return {
    slug,
    name: profile.name,
    label: labelOf(profile),
    actor: profile.actor ?? '',
    appearances,
    portrait: profile.portrait
      ? { ...profile.portrait, ...toImageRef(images, profile.portrait.src) }
      : null,
    color: profile.color ?? null,
  };
}

function toProfile(
  images: ImageMetaFile,
  slug: string,
  profile: CharacterProfileRecord,
  appearances: number,
): CharacterProfile {
  return { ...toListEntry(images, slug, profile, appearances), summary: profile.summary ?? '' };
}

function characterEpisodeAppearance(
  episode: RawEpisode,
  appearances: number,
): CharacterEpisodeAppearance {
  const item = toListItem(episode);
  return {
    slug: item.slug,
    title: item.title,
    seasonNumber: item.seasonNumber,
    episodeNumber: item.episodeNumber,
    appearances,
  };
}

export function seasonEpisodeCounts(episodes: RawEpisode[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const episode of episodes) {
    counts[episode.meta.season] = (counts[episode.meta.season] ?? 0) + 1;
  }
  return counts;
}

const COMPANION_LIMIT = 6;

/** The characters who speak in the most scenes alongside `slug`, most first. */
export function findCompanions(raw: RawOffice, slug: string): Companion[] {
  const shared = new Map<string, number>();
  for (const episode of raw.episodes) {
    for (const lines of sceneLines(episode.records)) {
      const speakers = new Set(lines.flatMap(whoSlugs));
      if (!speakers.delete(slug)) continue;
      for (const other of speakers) shared.set(other, (shared.get(other) ?? 0) + 1);
    }
  }
  return [...shared]
    .filter(([other]) => raw.characters[other])
    .sort(([slugA, a], [slugB, b]) => b - a || slugA.localeCompare(slugB))
    .slice(0, COMPANION_LIMIT)
    .map(([other, scenes]) => {
      const { name, portrait } = toListEntry(raw.images, other, raw.characters[other]!, 0);
      return { slug: other, name, portrait, scenes };
    });
}

function isQuote(entry: Quote | Direction): entry is Quote {
  return 'speaker' in entry;
}

/** Long enough to be a conversation, short enough to read at a glance. */
function isShortExchange(scene: Scene, quotes: Quote[]): boolean {
  if (scene.deleted !== undefined || scene.rerun) return false;
  if (quotes.length !== scene.entries.length) return false;
  if (quotes.length < 3 || quotes.length > 6) return false;
  if (new Set(quotes.map((quote) => quote.speaker)).size < 2) return false;
  const lengths = quotes.map((quote) => quote.text.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return total >= 140 && total <= 340 && Math.max(...lengths) <= 180;
}

function speakerSlugs(quotes: Quote[]): string[] {
  return quotes.flatMap((quote) =>
    quote.isAnnotated ? Object.keys(quote.characters) : [quote.character],
  );
}

/** `count` short scenes, evenly spaced through the show so every season is represented. */
export function pickExchanges(episodes: EpisodeView[], count: number): Exchange[] {
  const all = episodes.flatMap((view) => {
    const { slug, title, seasonNumber, episodeNumber, still } = view.meta();
    const episode = { slug, title, seasonNumber, episodeNumber };
    return view.scenes().flatMap((scene, sceneIndex) => {
      const quotes = scene.entries.filter(isQuote);
      if (!isShortExchange(scene, quotes)) return [];
      const pages = view.speakerIndex();
      const speakerIndex = Object.fromEntries(
        speakerSlugs(quotes).flatMap((slug) => (pages[slug] ? [[slug, pages[slug]]] : [])),
      );
      return [{ episode, still, sceneIndex, quotes, speakerIndex }];
    });
  });
  if (all.length <= count) return all;
  return Array.from({ length: count }, (_, i) => all[Math.floor((i * all.length) / count)]!);
}

export interface CharacterView {
  profile(): CharacterProfile;
  lineCount(): number;
  appearances(): number;
  episodes(): CharacterEpisodeAppearance[];
  firstAppearance(): EpisodeListItem | null;
  lastAppearance(): EpisodeListItem | null;
  detail(): CharacterDetail;
}

export function createCharacterView(raw: RawOffice, slug: string): CharacterView {
  const profileRecord = raw.characters[slug];
  if (!profileRecord) throw new Error(`Unknown character slug "${slug}"`);

  const lineCount = memo(() => countCharacterLines(raw.episodes, slug));

  const episodeAppearanceList = memo((): CharacterEpisodeAppearance[] =>
    raw.episodes
      .map((episode) => ({ episode, count: countCharacterLinesInEpisode(episode, slug) }))
      .filter(({ count }) => count > 0)
      .map(({ episode, count }) => characterEpisodeAppearance(episode, count))
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber),
  );

  const profile = memo(() => toProfile(raw.images, slug, profileRecord, lineCount()));

  const toEpisodeListItem = (entry: CharacterEpisodeAppearance): EpisodeListItem => ({
    slug: entry.slug,
    title: entry.title,
    seasonNumber: entry.seasonNumber,
    episodeNumber: entry.episodeNumber,
  });

  const firstAppearance = memo((): EpisodeListItem | null => {
    const list = episodeAppearanceList();
    return list.length > 0 ? toEpisodeListItem(list[0]!) : null;
  });

  const lastAppearance = memo((): EpisodeListItem | null => {
    const list = episodeAppearanceList();
    return list.length > 0 ? toEpisodeListItem(list[list.length - 1]!) : null;
  });

  const detail = memo((): CharacterDetail => ({
    character: profile(),
    episodes: episodeAppearanceList(),
    seasonEpisodeCounts: seasonEpisodeCounts(raw.episodes),
    companions: findCompanions(raw, slug),
  }));

  return {
    profile,
    lineCount,
    appearances: lineCount,
    episodes: episodeAppearanceList,
    firstAppearance,
    lastAppearance,
    detail,
  };
}

export interface EpisodeView {
  meta(): SeasonEpisode;
  quoteCount(): number;
  /** Scenes with speakers under their short script labels. */
  scenes(): Scene[];
  /** Scenes with speakers under their full names, for lines read out of context. */
  fullNameScenes(): Scene[];
  appearances(): CharacterAppearances;
  speakerIndex(): Record<string, string>;
  detail(): EpisodeDetail;
}

export interface EpisodeNeighbors {
  previous: RawEpisode | undefined;
  next: RawEpisode | undefined;
}

export function createEpisodeView(
  raw: RawOffice,
  episode: RawEpisode,
  neighbors: EpisodeNeighbors,
): EpisodeView {
  const meta = memo(() => toSeasonEpisode(raw.images, episode));
  const quoteCount = memo(() => episodeQuoteCount(episode));
  const scenes = memo(() =>
    buildScenes(buildLabels(raw.speakers, raw.characters), episode.records),
  );
  const fullNameScenes = memo(() =>
    buildScenes({ ...raw.speakers, ...raw.characters }, episode.records),
  );
  const appearances = memo(() => episodeAppearances(raw.characters, episode));
  const speakerIndex = memo(() => buildSpeakerIndex(raw.characters, episode));
  const colors = memo(() => buildColorIndex(raw.characters, episode));

  const detail = memo((): EpisodeDetail => ({
    episode: {
      ...meta(),
      airDate: episode.meta.air_date ?? null,
      directedBy: episode.meta.directed_by ?? [],
      writtenBy: episode.meta.written_by ?? [],
      characters: appearances(),
      scenes: scenes(),
    },
    previous: toNeighbor(neighbors.previous),
    next: toNeighbor(neighbors.next),
    speakerIndex: speakerIndex(),
    colors: colors(),
  }));

  return { meta, quoteCount, scenes, fullNameScenes, appearances, speakerIndex, detail };
}
