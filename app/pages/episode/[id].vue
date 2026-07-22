<script setup lang="ts">
import { computed } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import CharacterBadges from '@/components/features/CharacterBadges.vue';
import QuoteList from '@/components/features/QuoteList.vue';
import { episodeImage } from '@/lib/utils';
import type { EpisodeDetail } from '@/types';

const route = useRoute();

const { data } = await useFetch<EpisodeDetail>(() => `/api/episodes/${route.params.id}`, {
  key: () => `episode:${route.params.id}`,
});

if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Episode not found' });

const episode = computed(() => data.value?.episode ?? null);

const breadcrumbs = computed(() => {
  const current = episode.value;
  if (!current) return [{ text: 'Home', to: '/' }];
  return [
    { text: 'Home', to: '/' },
    { text: `Season ${current.seasonNumber}`, to: `/season/${current.seasonNumber}` },
    { text: current.title },
  ];
});

const hasCharacters = computed(() => Object.keys(episode.value?.characters ?? {}).length > 0);

/** Width the speaker column needs for most lines, ignoring outlier multi-speaker annotations. */
const speakerWidth = computed(() => {
  const current = episode.value;
  if (!current) return null;
  const lengths: number[] = [];
  for (const scene of current.scenes) {
    for (const quote of scene.quotes) {
      const name = quote.isAnnotated
        ? quote.speaker.replace(/{([^}]+)}/g, (_, slug: string) => quote.characters[slug] ?? slug)
        : quote.speaker;
      lengths.push(name.length);
    }
  }
  if (lengths.length === 0) return null;
  lengths.sort((a, b) => a - b);
  const percentile = lengths[Math.floor(lengths.length * 0.85)] ?? lengths[lengths.length - 1]!;
  return `${Math.min(Math.max(percentile + 1, 6), 14)}ch`;
});

useSeoMeta({
  title: () => (episode.value ? `${episode.value.title} | The Office Quotes` : 'The Office Quotes'),
  description: () => episode.value?.description ?? '',
  ogTitle: () => episode.value?.title ?? '',
  ogDescription: () => episode.value?.description ?? '',
  ogImage: () =>
    episode.value ? episodeImage(episode.value.seasonNumber, episode.value.episodeNumber) : '',
});
</script>

<template>
  <div v-if="data && episode" class="w-full pb-12">
    <Breadcrumb :items="breadcrumbs" />

    <div class="mx-auto max-w-4xl px-4 py-6">
      <header class="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div class="sm:flex">
          <img
            :src="episodeImage(episode.seasonNumber, episode.episodeNumber)"
            :alt="episode.title"
            loading="lazy"
            class="h-48 w-full object-cover sm:h-auto sm:w-72 sm:shrink-0"
          />
          <div class="p-5">
            <p class="text-sm font-medium tracking-wide text-blue-600 uppercase">
              Season {{ episode.seasonNumber }}, Episode {{ episode.episodeNumber }}
            </p>
            <h1 class="font-display mt-1 text-3xl text-gray-900">{{ episode.title }}</h1>
            <p v-if="episode.description" class="mt-3 text-gray-700">
              {{ episode.description }}
            </p>
            <CharacterBadges v-if="hasCharacters" :characters="episode.characters" class="mt-4" />
          </div>
        </div>
      </header>

      <div class="mt-6 space-y-4">
        <section
          v-for="(scene, sceneIndex) in episode.scenes"
          :key="sceneIndex"
          class="overflow-hidden rounded-lg border border-gray-200 bg-white py-2"
        >
          <QuoteList
            :quotes="scene.quotes"
            :scene-index="sceneIndex"
            :speaker-index="data.speakerIndex"
            :speaker-width="speakerWidth"
          />
        </section>
      </div>

      <nav class="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <NuxtLink
          v-if="data.previous"
          :to="`/episode/${data.previous.slug}`"
          class="rounded-lg border border-gray-200 bg-white px-4 py-3 transition-colors hover:border-blue-300"
        >
          <span class="block text-xs text-gray-500">
            Previous: S{{ data.previous.seasonNumber }}E{{ data.previous.episodeNumber }}
          </span>
          <span class="font-medium text-blue-600">{{ data.previous.title }}</span>
        </NuxtLink>
        <span v-else />

        <NuxtLink
          v-if="data.next"
          :to="`/episode/${data.next.slug}`"
          class="rounded-lg border border-gray-200 bg-white px-4 py-3 transition-colors hover:border-blue-300 sm:text-right"
        >
          <span class="block text-xs text-gray-500">
            Next: S{{ data.next.seasonNumber }}E{{ data.next.episodeNumber }}
          </span>
          <span class="font-medium text-blue-600">{{ data.next.title }}</span>
        </NuxtLink>
      </nav>
    </div>
  </div>
</template>
