/** A source image; size and preview are absent until Nuxt has processed it once. */
export interface ImageRef {
  /** Path under `app/assets/images`, for Nuxt Image. */
  src: string;
  width?: number;
  height?: number;
  /** Tiny inline preview, shown until the image loads. */
  placeholder?: string;
}

export interface CharacterAppearance {
  name: string;
  appearances: number;
}

export type CharacterAppearances = Record<string, CharacterAppearance>;

export interface EpisodeListItem {
  seasonNumber: number;
  episodeNumber: number;
  slug: string;
  title: string;
}

export interface SeasonEpisode extends EpisodeListItem {
  description: string;
  still: ImageRef;
}

export interface SeasonListItem {
  seasonNumber: number;
  episodeCount: number;
  still: ImageRef;
}

export interface SeasonDetail {
  seasonNumber: number;
  episodeCount: number;
  episodes: SeasonEpisode[];
}

interface QuoteDetails {
  /** Set when the line is spoken to the documentary crew, away from the scene. */
  mode?: 'talking-head';
  /** How the whole line is delivered, e.g. "whispering" or "on the phone". */
  manner?: string;
  /** Addressee names, present only when the scene leaves them unclear. */
  to?: string[];
}

export interface SpokenQuote extends QuoteDetails {
  isAnnotated: false;
  speaker: string;
  text: string;
  character: string;
}

/** Several speakers or a custom label; `{slug}` in `speaker` resolves through `characters`. */
export interface AnnotatedQuote extends QuoteDetails {
  isAnnotated: true;
  speaker: string;
  text: string;
  characters: Record<string, string>;
}

export type Quote = SpokenQuote | AnnotatedQuote;

/** Something that happens in a scene without anyone in particular speaking. */
export interface Direction {
  direction: string;
}

export interface Scene {
  /** 1-based position in the episode. */
  number: number;
  /** deleted_scene index when this scene is a cut/superfan scene, else absent. */
  deleted?: number;
  /** Cut from the first broadcast and shown only in the rerun. */
  rerun?: true;
  loc?: string;
  entries: (Quote | Direction)[];
}

export type Episode = SeasonEpisode & {
  /** ISO date of the first broadcast. */
  airDate: string | null;
  directedBy: string[];
  writtenBy: string[];
  characters: CharacterAppearances;
  scenes: Scene[];
};

export interface EpisodeNeighbor {
  slug: string;
  title: string;
  seasonNumber: number;
  episodeNumber: number;
}

export interface EpisodeDetail {
  episode: Episode;
  previous: EpisodeNeighbor | null;
  next: EpisodeNeighbor | null;
  /** Speaker slugs that resolve to a real character; a speaker is a link iff it is a key here. */
  speakerIndex: Record<string, string>;
  /** Speaker slug -> hand-picked hue, only for characters that have one. */
  colors: Record<string, string>;
}

export interface Portrait extends ImageRef {
  /** Point to keep in view when cropped, as fractions of width and height. */
  focus?: { x: number; y: number };
}

export interface CharacterListEntry {
  slug: string;
  name: string;
  /** Short name used in scripts, often just the first name. */
  label: string;
  actor: string;
  appearances: number;
  portrait: Portrait | null;
  /** Hand-picked hue, when the character has one. */
  color: string | null;
}

export type CharacterProfile = CharacterListEntry & {
  summary: string;
};

export interface CharacterEpisodeAppearance {
  slug: string;
  title: string;
  seasonNumber: number;
  episodeNumber: number;
  appearances: number;
}

/** Someone who often speaks in the same scenes as the character being viewed. */
export interface Companion {
  slug: string;
  name: string;
  portrait: Portrait | null;
  /** Scenes in which both of them speak. */
  scenes: number;
}

export interface CharacterDetail {
  character: CharacterProfile;
  episodes: CharacterEpisodeAppearance[];
  /** Total episodes per season number, so a season header can read "X of Y episodes". */
  seasonEpisodeCounts: Record<number, number>;
  /** The characters they share the most scenes with, most first. */
  companions: Companion[];
}

/** A short whole scene, small enough to quote on its own. */
export interface Exchange {
  episode: EpisodeListItem;
  still: ImageRef;
  /** 0-based, matching the `#q-{scene}-{quote}` anchors on the episode page. */
  sceneIndex: number;
  quotes: Quote[];
  /** Speakers with a page of their own, slug -> name. */
  speakerIndex: Record<string, string>;
}

export interface HomeData {
  stats: SiteStats;
  exchanges: Exchange[];
  /** Speaker slug -> hand-picked hue. */
  colors: Record<string, string>;
  cast: CharacterListEntry[];
  seasons: SeasonListItem[];
}

export interface SiteStats {
  seasons: number;
  episodes: number;
  quotes: number;
  characters: number;
}
