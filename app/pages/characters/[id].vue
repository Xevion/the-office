<script setup lang="ts">
import { computed } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import type { CharacterDetail, CharacterEpisodeAppearance } from '@/types';
import { characterPortrait, formatCount } from '@/lib/utils';

const route = useRoute();
const { data } = await useFetch<CharacterDetail>(() => `/api/characters/${route.params.id}`, {
  key: () => `character:${route.params.id}`,
});
if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Character not found' });

const character = computed(() => data.value!.character);

const episodesBySeason = computed(() => {
  const groups = new Map<number, CharacterEpisodeAppearance[]>();
  for (const episode of data.value!.episodes) {
    const bucket = groups.get(episode.seasonNumber);
    if (bucket) bucket.push(episode);
    else groups.set(episode.seasonNumber, [episode]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b);
});

const breadcrumbs = computed(() => [
  { text: 'Home', to: '/' },
  { text: 'Characters', to: '/characters' },
  { text: character.value.name },
]);

useSeoMeta({
  title: () => `${character.value.name} - The Office`,
  description: () =>
    character.value.summary || `Every episode ${character.value.name} appears in, from The Office.`,
});
</script>

<template>
  <div>
    <Breadcrumb :items="breadcrumbs" />
    <div class="mx-auto max-w-4xl px-4 py-6">
      <div class="flex flex-col gap-6 sm:flex-row">
        <div
          class="h-40 w-40 shrink-0 self-center overflow-hidden rounded-lg bg-gray-100 sm:self-start"
        >
          <img
            v-if="character.hasPortrait"
            :src="characterPortrait(character.slug)"
            :alt="character.name"
            class="h-full w-full object-cover"
          />
        </div>
        <div class="flex flex-col gap-2">
          <h1 class="font-display text-3xl text-gray-900">{{ character.name }}</h1>
          <p v-if="character.actor" class="text-gray-500">{{ character.actor }}</p>
          <p v-if="character.summary" class="text-gray-700">{{ character.summary }}</p>
          <p class="text-sm text-gray-400 tabular-nums">
            {{ formatCount(character.appearances) }}
            {{ character.appearances === 1 ? 'line' : 'lines' }} total
          </p>
        </div>
      </div>

      <div class="mt-10 flex flex-col gap-8">
        <div v-for="[seasonNumber, episodes] in episodesBySeason" :key="seasonNumber">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="font-display text-xl text-gray-800">Season {{ seasonNumber }}</h2>
            <span class="text-sm text-gray-400 tabular-nums">
              Appears in {{ episodes.length }} of
              {{ data!.seasonEpisodeCounts[seasonNumber] }} episodes
            </span>
          </div>
          <ul class="mt-3 divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
            <li v-for="episode in episodes" :key="episode.slug">
              <NuxtLink
                :to="`/episode/${episode.slug}`"
                class="flex items-center justify-between px-4 py-3 transition-colors hover:bg-gray-50"
              >
                <span class="text-gray-900">{{ episode.title }}</span>
                <span class="text-sm text-gray-400 tabular-nums">
                  {{ formatCount(episode.appearances) }}
                  {{ episode.appearances === 1 ? 'line' : 'lines' }}
                </span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
