<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import { episodeImage } from '@/lib/utils';
import type { SeasonDetail } from '@/types';
import { computed } from 'vue';

const route = useRoute();
const idParam = route.params.id;
const seasonNumber = Number(Array.isArray(idParam) ? idParam[0] : idParam);

if (!Number.isInteger(seasonNumber)) {
  throw createError({ statusCode: 404, statusMessage: 'Season not found' });
}

const { data } = await useFetch<SeasonDetail>(() => `/api/seasons/${seasonNumber}`, {
  key: () => `season:${seasonNumber}`,
});

if (!data.value) {
  throw createError({ statusCode: 404, statusMessage: 'Season not found' });
}

const season = computed(() => data.value!);

useSeoMeta({
  title: `Season ${seasonNumber} - The Office`,
  description: () =>
    `All ${season.value.episodeCount} episodes from Season ${seasonNumber} of The Office.`,
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: `Season ${seasonNumber}` }]" />
    <div class="mx-auto max-w-4xl px-4 py-6">
      <h1 class="font-display text-ink text-3xl">Season {{ seasonNumber }}</h1>
      <p class="text-ink-muted mt-1 text-sm">
        {{ season.episodeCount }} {{ season.episodeCount === 1 ? 'episode' : 'episodes' }}
      </p>

      <div class="mt-6 flex flex-col gap-4">
        <NuxtLink
          v-for="episode in season.episodes"
          :key="episode.slug"
          :to="`/episode/${episode.slug}`"
          class="border-rule bg-surface flex gap-4 overflow-hidden rounded-lg border p-3 transition-shadow hover:shadow-md sm:p-4"
        >
          <div class="bg-sunken aspect-video w-28 shrink-0 overflow-hidden rounded-md sm:w-48">
            <img
              :src="episodeImage(episode.seasonNumber, episode.episodeNumber, 'thumbnail')"
              :alt="episode.title"
              class="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <span class="text-ink-faint text-xs font-medium tabular-nums">
              Episode {{ episode.episodeNumber }}
            </span>
            <span class="font-display text-ink text-lg">{{ episode.title }}</span>
            <p class="text-ink-muted line-clamp-2 text-sm sm:line-clamp-3">
              {{ episode.description }}
            </p>
          </div>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
