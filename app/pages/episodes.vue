<script setup lang="ts">
import { computed, ref } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import EpisodeRow from '@/components/features/EpisodeRow.vue';
import type { SeasonDetail } from '@/types';

const { data } = await useFetch<SeasonDetail[]>('/api/seasons', { key: 'season-details' });

const query = ref('');

const seasons = computed(() => {
  const term = query.value.trim().toLowerCase();
  const all = data.value ?? [];
  if (!term) return all;
  return all
    .map((season) => ({
      ...season,
      episodes: season.episodes.filter((episode) =>
        `${episode.title} ${episode.description}`.toLowerCase().includes(term),
      ),
    }))
    .filter((season) => season.episodes.length > 0);
});

const shown = computed(() =>
  seasons.value.reduce((total, season) => total + season.episodes.length, 0),
);

const breadcrumbs = [{ text: 'Home', to: '/' }, { text: 'Episodes' }];

usePageMeta({
  title: 'Episodes',
  description: 'Every episode of The Office (US), season by season.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="breadcrumbs" />
    <div class="mx-auto max-w-4xl px-4 py-6">
      <h1 class="page-title">Episodes</h1>

      <div class="filter-bar">
        <input
          v-model="query"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          aria-label="Filter episodes"
          placeholder="Filter by title or description..."
          class="border-rule bg-surface text-ink placeholder:text-ink-faint focus:border-link focus:ring-link w-full rounded-lg border px-3 py-2 text-sm focus:ring-1 focus:outline-none sm:w-72"
        />
        <nav class="flex flex-wrap gap-1 text-sm" aria-label="Jump to season">
          <a
            v-for="season in seasons"
            :key="season.seasonNumber"
            :href="`#season-${season.seasonNumber}`"
            :aria-label="`Season ${season.seasonNumber}`"
            class="text-ink-muted hover:bg-hover hover:text-ink rounded-md px-2.5 py-1.5 tabular-nums"
            >{{ season.seasonNumber }}</a
          >
        </nav>
      </div>

      <p v-if="query.trim()" class="text-ink-muted mt-4 text-sm" role="status">
        {{
          shown === 0
            ? `No episodes match "${query.trim()}".`
            : `${shown} ${shown === 1 ? 'episode' : 'episodes'}`
        }}
      </p>

      <section
        v-for="season in seasons"
        :id="`season-${season.seasonNumber}`"
        :key="season.seasonNumber"
        class="season-section"
      >
        <h2 class="font-display text-ink flex items-baseline gap-3 text-2xl">
          <NuxtLink :to="`/season/${season.seasonNumber}`" class="hover:text-link">
            Season {{ season.seasonNumber }}
          </NuxtLink>
          <span class="text-ink-muted font-sans text-sm tracking-normal">
            {{ season.episodeCount }} episodes
          </span>
        </h2>
        <div class="divide-rule border-rule mt-3 flex flex-col divide-y border-y">
          <EpisodeRow v-for="episode in season.episodes" :key="episode.slug" :episode="episode" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.filter-bar {
  position: sticky;
  top: var(--header-h);
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-top: 0.75rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--sc-rule);
  background: var(--sc-page);
}
.season-section {
  margin-top: 2rem;
  /* Clears the header and the filter bar, which wraps to two rows on phones. */
  scroll-margin-top: calc(var(--header-h) + 7rem);
}
</style>
