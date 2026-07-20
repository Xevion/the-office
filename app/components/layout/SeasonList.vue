<script setup lang="ts">
import SeasonListItem from '@/components/layout/SeasonListItem.vue';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useEpisodesBySeason } from '@/composables/useEpisodesBySeason';
import { cn } from '@/lib/utils';
import { computed, ref, watch } from 'vue';

const route = useRoute();

const { episodes, seasons } = await useEpisodesBySeason();

/** The season a `/season/{n}` page is currently viewing, distinct from the season an open episode belongs to. */
const currentSeasonPage = computed(() => {
  const match = /^\/season\/(\d+)$/.exec(route.path);
  return match ? Number(match[1]) : null;
});

const activeSeasonNumber = computed(() => {
  if (currentSeasonPage.value !== null) return currentSeasonPage.value;
  const match = /^\/episode\/([^/]+)$/.exec(route.path);
  if (!match) return null;
  const episode = episodes.value.find((item) => item.slug === match[1]);
  return episode?.seasonNumber ?? null;
});

const openSeason = ref<string | undefined>(undefined);

watch(
  activeSeasonNumber,
  (seasonNumber) => {
    if (seasonNumber !== null) openSeason.value = `season-${seasonNumber}`;
  },
  { immediate: true },
);
</script>

<template>
  <nav class="w-72 shrink-0" aria-label="Seasons">
    <Accordion v-model="openSeason" type="single" collapsible class="font-display">
      <AccordionItem
        v-for="season in seasons"
        :key="season.seasonNumber"
        :value="`season-${season.seasonNumber}`"
      >
        <AccordionTrigger
          :class="
            cn(
              'px-4 text-lg hover:no-underline',
              currentSeasonPage === season.seasonNumber ? 'text-blue-700' : 'text-gray-900',
            )
          "
        >
          Season {{ season.seasonNumber }}
        </AccordionTrigger>
        <AccordionContent class="px-1 pb-1">
          <SeasonListItem
            v-for="episode in season.episodes"
            :key="episode.slug"
            :episode="episode"
          />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  </nav>
</template>
