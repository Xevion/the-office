import type { EpisodeListItem } from '@/types';
import { computed } from 'vue';

export interface SeasonGroup {
  seasonNumber: number;
  episodes: EpisodeListItem[];
}

/** Shares one `episodes` payload across every caller; a second key would embed the corpus twice. */
export async function useEpisodesBySeason() {
  const { data } = await useFetch<EpisodeListItem[]>('/api/episodes', { key: 'episodes' });

  const episodes = computed(() => data.value ?? []);

  const seasons = computed<SeasonGroup[]>(() => {
    const groups = new Map<number, EpisodeListItem[]>();
    for (const episode of episodes.value) {
      const list = groups.get(episode.seasonNumber);
      if (list) list.push(episode);
      else groups.set(episode.seasonNumber, [episode]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a - b)
      .map(([seasonNumber, seasonEpisodes]) => ({
        seasonNumber,
        episodes: [...seasonEpisodes].sort((a, b) => a.episodeNumber - b.episodeNumber),
      }));
  });

  return { episodes, seasons };
}
