<script setup lang="ts">
import { computed } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import ImageViewer from '@/components/common/ImageViewer.vue';
import CharacterPortrait from '@/components/features/CharacterPortrait.vue';
import type { CharacterDetail, CharacterEpisodeAppearance } from '@/types';
import { formatCount } from '@/lib/utils';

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
        <component
          :is="character.portrait ? ImageViewer : 'div'"
          v-bind="character.portrait ? { image: character.portrait, alt: character.name } : {}"
          class="w-40 shrink-0 self-center sm:self-start"
        >
          <CharacterPortrait
            :portrait="character.portrait"
            :name="character.name"
            priority
            class="rounded-lg"
          />
        </component>
        <div class="flex flex-col gap-2">
          <p class="eyebrow">
            {{ formatCount(character.appearances) }}
            {{ character.appearances === 1 ? 'line' : 'lines' }}
          </p>
          <h1 class="page-title">{{ character.name }}</h1>
          <p v-if="character.actor" class="text-ink-muted">Played by {{ character.actor }}</p>
          <p v-if="character.summary" class="prose-read">{{ character.summary }}</p>
        </div>
      </div>

      <div class="mt-10 flex flex-col gap-8">
        <div v-for="[seasonNumber, episodes] in episodesBySeason" :key="seasonNumber">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="font-display text-ink text-xl">Season {{ seasonNumber }}</h2>
            <span class="text-ink-faint text-sm tabular-nums">
              Appears in {{ episodes.length }} of
              {{ data!.seasonEpisodeCounts[seasonNumber] }} episodes
            </span>
          </div>
          <ul class="divide-rule border-rule bg-surface mt-3 divide-y rounded-lg border">
            <li v-for="episode in episodes" :key="episode.slug">
              <NuxtLink
                :to="`/episode/${episode.slug}`"
                class="hover:bg-hover flex items-center justify-between px-4 py-3 transition-colors"
              >
                <span class="text-ink">{{ episode.title }}</span>
                <span class="text-ink-faint text-sm tabular-nums">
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
