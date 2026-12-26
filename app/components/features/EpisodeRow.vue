<script setup lang="ts">
import AppImage from '@/components/common/AppImage.vue';
import type { SeasonEpisode } from '@/types';

defineProps<{ episode: SeasonEpisode }>();
</script>

<template>
  <NuxtLink
    :to="`/episode/${episode.slug}`"
    class="group hover:bg-hover flex gap-4 px-2 py-4 transition-colors sm:gap-6"
  >
    <AppImage
      :image="episode.still"
      alt=""
      sizes="192px"
      class="aspect-video w-28 shrink-0 self-start rounded-md sm:w-48"
    />
    <div class="flex min-w-0 flex-col gap-1">
      <span class="text-ink-faint text-sm tabular-nums">Episode {{ episode.episodeNumber }}</span>
      <span class="font-display text-ink group-hover:text-link text-xl">{{ episode.title }}</span>
      <p class="prose-read line-clamp-2 sm:line-clamp-3">{{ episode.description }}</p>
    </div>
  </NuxtLink>
</template>
