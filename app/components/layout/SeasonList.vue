<script setup lang="ts">
import SeasonListItem from '@/components/layout/SeasonListItem.vue';
import { useEpisodesBySeason } from '@/composables/useEpisodesBySeason';
import { ChevronDownIcon } from '@lucide/vue';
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

const openSeason = ref<number | null>(null);

watch(
  activeSeasonNumber,
  (seasonNumber) => {
    if (seasonNumber !== null) openSeason.value = seasonNumber;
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

// Waits out the opening animation, which moves the rows.
const OPEN_MS = 250;
function revealAfterOpen() {
  void nextTick(() => setTimeout(revealActive, OPEN_MS));
}
onMounted(revealAfterOpen);
watch(() => route.path, revealAfterOpen);

function toggle(seasonNumber: number) {
  openSeason.value = openSeason.value === seasonNumber ? null : seasonNumber;
}

/** Up, Down, Home and End move between season headings. */
function moveFocus(event: KeyboardEvent) {
  const headings = [...(root.value?.querySelectorAll<HTMLElement>('h3 button') ?? [])];
  const at = headings.indexOf(event.currentTarget as HTMLElement);
  const count = headings.length;
  const next = { ArrowDown: at + 1, ArrowUp: at - 1 + count, Home: 0, End: count - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  headings[next % count]?.focus();
}
</script>

<template>
  <nav ref="root" aria-labelledby="sidebar-seasons">
    <h2 id="sidebar-seasons" class="eyebrow px-3 pb-2">Seasons</h2>
    <div v-for="season in seasons" :key="season.seasonNumber" class="font-display">
      <h3>
        <button
          :id="`sidebar-season-${season.seasonNumber}`"
          type="button"
          :aria-expanded="openSeason === season.seasonNumber"
          :aria-controls="`sidebar-episodes-${season.seasonNumber}`"
          class="hover:bg-hover focus-visible:ring-link flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset"
          :class="activeSeasonNumber === season.seasonNumber ? 'text-link' : 'text-ink'"
          @click="toggle(season.seasonNumber)"
          @keydown="moveFocus"
        >
          <span class="flex-1">Season {{ season.seasonNumber }}</span>
          <span class="text-ink-muted font-sans text-xs tabular-nums">
            {{ season.episodes.length }}
            <span class="sr-only">episodes</span>
          </span>
          <ChevronDownIcon
            class="text-ink-muted size-4 shrink-0 transition-transform duration-200"
            :class="{ 'rotate-180': openSeason === season.seasonNumber }"
          />
        </button>
      </h3>
      <Transition name="fold">
        <div
          v-if="openSeason === season.seasonNumber"
          :id="`sidebar-episodes-${season.seasonNumber}`"
          role="region"
          :aria-labelledby="`sidebar-season-${season.seasonNumber}`"
          class="fold"
        >
          <div class="min-h-0 overflow-hidden text-sm">
            <div class="border-rule mt-1 mb-3 ml-4 border-l">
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
            </div>
          </div>
        </div>
      </Transition>
    </div>
  </nav>
</template>

<style scoped>
.fold {
  display: grid;
  grid-template-rows: 1fr;
}
.fold-enter-active,
.fold-leave-active {
  transition: grid-template-rows 0.2s ease-out;
}
.fold-enter-from,
.fold-leave-to {
  grid-template-rows: 0fr;
}
@media (prefers-reduced-motion: reduce) {
  .fold-enter-active,
  .fold-leave-active {
    transition: none;
  }
}
</style>
