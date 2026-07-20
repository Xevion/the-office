<script setup lang="ts">
import { cn, pad2 } from '@/lib/utils';
import type { EpisodeListItem } from '@/types';
import type { HTMLAttributes } from 'vue';
import { computed } from 'vue';

const props = defineProps<
  {
    episode: EpisodeListItem;
  } & { class?: HTMLAttributes['class'] }
>();

const route = useRoute();

const isActive = computed(() => route.path === `/episode/${props.episode.slug}`);
</script>

<template>
  <NuxtLink
    :id="`s-${episode.seasonNumber}-ep-${episode.episodeNumber}`"
    tabindex="0"
    :aria-label="`Episode ${episode.episodeNumber}: ${episode.title}`"
    :aria-current="isActive ? 'page' : undefined"
    :to="`/episode/${episode.slug}`"
    :class="
      cn(
        'group/item focus-visible:ring-ring focus-visible:bg-accent/50 ml-2 flex py-2 pr-3 pl-4 leading-6 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        isActive ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100',
        props.class,
      )
    "
  >
    <span class="text-foreground/50 pr-2 tabular-nums select-none" :aria-hidden="true">
      {{ pad2(episode.episodeNumber) }}
    </span>
    <span :class="isActive ? 'text-blue-700' : 'text-foreground/80 group-hover/item:text-black'">
      {{ episode.title }}
    </span>
  </NuxtLink>
</template>
