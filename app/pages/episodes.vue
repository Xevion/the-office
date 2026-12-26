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
      <h1 class="font-display text-ink text-3xl">Episodes</h1>

      <section v-for="season in seasons" :key="season.seasonNumber" class="mt-8">
        <h2 class="font-display text-ink mb-3 text-xl">
          Season {{ season.seasonNumber }}
          <span class="text-ink-muted text-sm font-normal"
            >({{ season.episodes.length }} episodes)</span
          >
        </h2>
        <ol class="divide-rule border-rule bg-surface divide-y overflow-hidden rounded-lg border">
          <li v-for="episode in season.episodes" :key="episode.slug">
            <NuxtLink
              :to="`/episode/${episode.slug}`"
              class="hover:bg-hover flex items-baseline gap-3 px-4 py-2.5"
            >
              <span class="text-ink-faint w-7 shrink-0 text-sm tabular-nums">{{
                pad2(episode.episodeNumber)
              }}</span>
              <span class="text-ink">{{ episode.title }}</span>
            </NuxtLink>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>
