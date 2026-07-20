<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import { episodeImage } from '@/lib/utils';
import type { SeasonListItem } from '@/types';
import { computed } from 'vue';

const { data } = await useFetch<SeasonListItem[]>('/api/seasons', {
  key: 'seasons',
});

const seasons = computed(() => data.value ?? []);

useSeoMeta({
  title: 'Seasons - The Office',
  description: 'Browse all nine seasons of The Office and jump into any episode.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: 'Seasons' }]" />
    <div class="mx-auto max-w-6xl px-4 py-6">
      <h1 class="font-display text-3xl text-gray-900">Seasons</h1>

      <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="season in seasons"
          :key="season.seasonNumber"
          :to="`/season/${season.seasonNumber}`"
          class="flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-shadow hover:shadow-md"
        >
          <div class="aspect-video w-full bg-gray-100">
            <img
              v-if="season.firstEpisode"
              :src="
                episodeImage(season.seasonNumber, season.firstEpisode.episodeNumber, 'thumbnail')
              "
              :alt="`Season ${season.seasonNumber}`"
              class="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div class="flex flex-col gap-1 p-4">
            <span class="font-display text-xl text-gray-900">Season {{ season.seasonNumber }}</span>
            <span class="text-sm text-gray-500">
              {{ season.episodeCount }} {{ season.episodeCount === 1 ? 'episode' : 'episodes' }}
            </span>
          </div>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
