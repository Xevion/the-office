<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import { useEpisodesBySeason } from '@/composables/useEpisodesBySeason';
import { pad2 } from '@/lib/utils';

const { seasons } = await useEpisodesBySeason();

const breadcrumbs = [{ text: 'Home', to: '/' }, { text: 'Episodes' }];
</script>

<template>
  <div>
    <Breadcrumb :items="breadcrumbs" />
    <div class="mx-auto max-w-4xl px-4 py-6">
      <h1 class="font-display text-3xl text-gray-900">Episodes</h1>

      <section v-for="season in seasons" :key="season.seasonNumber" class="mt-8">
        <h2 class="font-display mb-3 text-xl text-gray-900">
          Season {{ season.seasonNumber }}
          <span class="text-sm font-normal text-gray-500"
            >({{ season.episodes.length }} episodes)</span
          >
        </h2>
        <ol
          class="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white"
        >
          <li v-for="episode in season.episodes" :key="episode.slug">
            <NuxtLink
              :to="`/episode/${episode.slug}`"
              class="flex items-baseline gap-3 px-4 py-2.5 hover:bg-gray-50"
            >
              <span class="w-7 shrink-0 text-sm text-gray-400 tabular-nums">{{
                pad2(episode.episodeNumber)
              }}</span>
              <span class="text-gray-900">{{ episode.title }}</span>
            </NuxtLink>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>
