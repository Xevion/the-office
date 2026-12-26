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
import { computed, nextTick, onMounted, ref, watch } from 'vue';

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

const root = ref<HTMLElement | null>(null);

/** Brings the open episode into view by scrolling the sidebar alone, never the page. */
function revealActive() {
  const active = root.value?.querySelector<HTMLElement>('[aria-current="page"]');
  const panel = root.value?.closest('aside');
  if (!active || !panel) return;
  const row = active.getBoundingClientRect();
  const view = panel.getBoundingClientRect();
  if (row.top >= view.top && row.bottom <= view.bottom) return;
  panel.scrollTop += row.top - view.top - view.height / 3;
}

// Waits out the accordion's opening animation, which moves the rows.
const ACCORDION_MS = 250;
function revealAfterOpen() {
  void nextTick(() => setTimeout(revealActive, ACCORDION_MS));
}
onMounted(revealAfterOpen);
watch(() => route.path, revealAfterOpen);
</script>

<template>
  <nav ref="root" aria-labelledby="sidebar-seasons">
    <h2 id="sidebar-seasons" class="eyebrow px-3 pb-2">Seasons</h2>
    <Accordion v-model="openSeason" type="single" collapsible class="font-display">
      <AccordionItem
        v-for="season in seasons"
        :key="season.seasonNumber"
        :value="`season-${season.seasonNumber}`"
        class="border-b-0"
      >
        <AccordionTrigger
          :class="
            cn(
              'hover:bg-hover cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-base hover:no-underline',
              activeSeasonNumber === season.seasonNumber ? 'text-link' : 'text-ink',
            )
          "
        >
          <span class="flex-1">Season {{ season.seasonNumber }}</span>
          <span class="text-ink-muted font-sans text-xs tabular-nums">
            {{ season.episodes.length }}
            <span class="sr-only">episodes</span>
          </span>
        </AccordionTrigger>
        <AccordionContent class="border-rule mt-1 mb-3 ml-4 border-l pb-0">
          <NuxtLink
            :to="`/season/${season.seasonNumber}`"
            class="season-row font-sans"
            :aria-current="currentSeasonPage === season.seasonNumber ? 'page' : undefined"
            :class="{ active: currentSeasonPage === season.seasonNumber }"
          >
            Season overview
          </NuxtLink>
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
