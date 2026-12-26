<script setup lang="ts">
import { pad2 } from '@/lib/utils';
import type { EpisodeListItem } from '@/types';
import { computed } from 'vue';

const props = defineProps<{ episode: EpisodeListItem }>();

const route = useRoute();

const isActive = computed(() => route.path === `/episode/${props.episode.slug}`);
</script>

<template>
  <NuxtLink
    :aria-label="`Episode ${episode.episodeNumber}: ${episode.title}`"
    :aria-current="isActive ? 'page' : undefined"
    :to="`/episode/${episode.slug}`"
    class="season-row"
    :class="{ active: isActive }"
  >
    <span class="text-ink-faint tabular-nums select-none" aria-hidden="true">
      {{ pad2(episode.episodeNumber) }}
    </span>
    <span>{{ episode.title }}</span>
  </NuxtLink>
</template>
