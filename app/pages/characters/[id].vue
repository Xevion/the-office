<script setup lang="ts">
import { computed } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import ImageViewer from '@/components/common/ImageViewer.vue';
import CharacterPortrait from '@/components/features/CharacterPortrait.vue';
import LinesChart from '@/components/features/LinesChart.vue';
import { useEpisodesBySeason } from '@/composables/useEpisodesBySeason';
import type { CharacterDetail, CharacterEpisodeAppearance } from '@/types';
import { formatCount } from '@/lib/utils';

const route = useRoute();
const { data } = await useFetch<CharacterDetail>(() => `/api/characters/${route.params.id}`, {
  key: () => `character:${route.params.id}`,
});
if (!data.value)
  throw createError({ statusCode: 404, statusMessage: 'Character not found', fatal: true });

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

const { episodes: allEpisodes } = await useEpisodesBySeason();

const facts = computed(() => {
  const appearances = data.value!.episodes;
  if (appearances.length === 0) return [];
  const busiest = appearances.reduce((a, b) => (b.appearances > a.appearances ? b : a));
  return [
    { label: 'First speaks in', episode: appearances[0]! },
    { label: 'Last speaks in', episode: appearances[appearances.length - 1]! },
    { label: `Most lines (${formatCount(busiest.appearances)})`, episode: busiest },
  ];
});

usePageMeta({
  title: () => character.value.name,
  description: () =>
    character.value.summary || `Every episode ${character.value.name} speaks in, from The Office.`,
  image: character.value.portrait ? { ref: character.value.portrait, shape: 'tall' } : undefined,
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
          <NuxtLink
            v-if="character.appearances > 0"
            :to="{ path: '/search', query: { who: character.slug } }"
            class="text-link mt-1 w-fit text-sm hover:underline"
          >
            Read all {{ character.name }}'s lines
          </NuxtLink>
        </div>
      </div>

      <dl class="border-rule mt-8 grid gap-4 border-y py-5 sm:grid-cols-3">
        <div v-for="fact in facts" :key="fact.label">
          <dt class="text-ink-muted text-sm">{{ fact.label }}</dt>
          <dd class="mt-0.5">
            <NuxtLink :to="`/episode/${fact.episode.slug}`" class="text-ink hover:text-link">
              {{ fact.episode.title }}
            </NuxtLink>
            <span class="text-ink-faint ml-1.5 text-sm whitespace-nowrap tabular-nums">
              S{{ fact.episode.seasonNumber }}E{{ fact.episode.episodeNumber }}
            </span>
          </dd>
        </div>
      </dl>

      <section class="mt-10">
        <h2 class="font-display text-ink text-xl">Lines per episode</h2>
        <p class="text-ink-muted mt-1 mb-6 text-sm">
          Speaks in {{ data!.episodes.length }} of {{ allEpisodes.length }} episodes. Each bar opens
          its episode.
        </p>
        <LinesChart
          :episodes="allEpisodes"
          :appearances="data!.episodes"
          :color="character.color"
        />

        <details class="mt-6">
          <summary class="text-link w-fit cursor-pointer text-sm hover:underline">
            Show as a list
          </summary>
          <div v-for="[seasonNumber, episodes] in episodesBySeason" :key="seasonNumber">
            <h3 class="font-display text-ink mt-6 flex items-baseline justify-between text-lg">
              Season {{ seasonNumber }}
              <span class="text-ink-muted font-sans text-sm tracking-normal tabular-nums">
                {{ episodes.length }} of {{ data!.seasonEpisodeCounts[seasonNumber] }} episodes
              </span>
            </h3>
            <ul class="divide-rule border-rule mt-2 divide-y border-y">
              <li v-for="episode in episodes" :key="episode.slug">
                <NuxtLink
                  :to="`/episode/${episode.slug}`"
                  class="hover:bg-hover flex justify-between gap-4 px-2 py-2"
                >
                  <span class="text-ink">{{ episode.title }}</span>
                  <span class="text-ink-muted shrink-0 text-sm tabular-nums">
                    {{ formatCount(episode.appearances) }}
                    {{ episode.appearances === 1 ? 'line' : 'lines' }}
                  </span>
                </NuxtLink>
              </li>
            </ul>
          </div>
        </details>
      </section>

      <section v-if="data!.companions.length > 0" class="mt-12">
        <h2 class="font-display text-ink text-xl">Most scenes with</h2>
        <ul class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6">
          <li v-for="companion in data!.companions" :key="companion.slug">
            <NuxtLink :to="`/characters/${companion.slug}`" class="group block">
              <CharacterPortrait
                :portrait="companion.portrait"
                :name="companion.name"
                class="rounded-lg"
              />
              <span class="text-ink group-hover:text-link mt-2 block text-sm font-semibold">
                {{ companion.name }}
              </span>
              <span class="text-ink-muted text-sm tabular-nums">
                {{ formatCount(companion.scenes) }}
                {{ companion.scenes === 1 ? 'scene' : 'scenes' }}
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
