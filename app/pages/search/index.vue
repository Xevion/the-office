<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { onKeyStroke, useDebounceFn } from '@vueuse/core';
import { FilmIcon, SearchIcon, UserIcon, XIcon } from '@lucide/vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import SearchResult from '@/components/features/SearchResult.vue';
import SpeakerPicker from '@/components/features/SpeakerPicker.vue';
import { formatCount } from '@/lib/utils';
import type { EntityResult, Passage } from '@/composables/useQuoteSearch';
import type { QueryWord } from '@/lib/searchMatch';

const PAGE_SIZE = 30;
const EXAMPLES = [
  "that's what she said",
  'identity theft',
  'parkour',
  "world's best boss",
  'beets',
];

const route = useRoute();
const router = useRouter();
const { load, search, pending, error, ready, totalQuotes, speakerOptions, cast } = useQuoteSearch();

function param(name: string): string {
  const value = route.query[name];
  return typeof value === 'string' ? value : '';
}

// Filled in from the URL once mounted, because the page is built without a query string.
const query = ref('');
const who = ref('');
const season = ref(0);
const limit = ref(PAGE_SIZE);

const passages = ref<Passage[]>([]);
/** How many quotes the passages hold so far. */
const shown = ref(0);
const total = ref(0);
const seasonCounts = ref<Record<number, number>>({});
const speakerCounts = ref<Record<string, number>>({});
const characters = ref<EntityResult[]>([]);
const episodes = ref<EntityResult[]>([]);
const words = ref<QueryWord[]>([]);
/** True once results on screen belong to a finished search, so refining never blanks the page. */
const settled = ref(false);

const active = computed(() => query.value.trim() !== '' || who.value !== '');
const entities = computed(() =>
  who.value || season.value ? [] : [...characters.value, ...episodes.value],
);

/** Passages under one heading for as long as the episode stays the same. */
const groups = computed(() => {
  const list: Passage[][] = [];
  for (const passage of passages.value) {
    const current = list.at(-1);
    if (current?.[0]?.episodeSlug === passage.episodeSlug) current.push(passage);
    else list.push([passage]);
  }
  return list;
});

const counted = computed(() => settled.value && active.value);
const seasons = computed(() => {
  const numbers = Array.from({ length: 9 }, (_, i) => i + 1);
  const most = Math.max(1, ...numbers.map((number) => seasonCounts.value[number] ?? 0));
  return numbers.map((number) => {
    const count = seasonCounts.value[number] ?? 0;
    return { number, count, share: count / most };
  });
});
/** The cast by who says it most, leaving out anyone who never does. */
const speakers = computed(() =>
  cast.value
    .map((speaker) => ({
      ...speaker,
      count: counted.value ? (speakerCounts.value[speaker.slug] ?? 0) : speaker.lines,
    }))
    .filter(({ slug, count }) => count > 0 || slug === who.value)
    .sort((a, b) => b.count - a.count),
);
/** The smaller parts, kept in a menu beside the cast buttons. */
const others = computed(() => {
  const main = new Set(cast.value.map(({ slug }) => slug));
  return speakerOptions.value.filter(({ slug }) => !main.has(slug));
});

function toggleSpeaker(slug: string) {
  who.value = who.value === slug ? '' : slug;
}

function toggleSeason(number: number) {
  season.value = season.value === number ? 0 : number;
}

function clearFilters() {
  who.value = '';
  season.value = 0;
}

async function runSearch() {
  if (!active.value) return;
  const response = await search(query.value.trim(), {
    limit: limit.value,
    who: who.value || undefined,
    season: season.value || undefined,
    countSpeakers: true,
  });
  if (response.stale) return;
  passages.value = response.passages;
  shown.value = response.results.length;
  total.value = response.total;
  seasonCounts.value = response.seasonCounts;
  speakerCounts.value = response.speakerCounts;
  characters.value = response.characters;
  episodes.value = response.episodes;
  words.value = response.words;
  settled.value = true;
}

const searchSoon = useDebounceFn(runSearch, 250);

function syncUrl() {
  const next = {
    q: query.value.trim() || undefined,
    who: who.value || undefined,
    season: season.value ? String(season.value) : undefined,
  };
  if (
    next.q === route.query.q &&
    next.who === route.query.who &&
    next.season === route.query.season
  )
    return;
  void router.replace({ query: next });
}

watch(query, () => {
  limit.value = PAGE_SIZE;
  syncUrl();
  if (!active.value) settled.value = false;
  void searchSoon();
});

watch([who, season], () => {
  limit.value = PAGE_SIZE;
  syncUrl();
  if (!active.value) settled.value = false;
  void runSearch();
});

function readUrl() {
  if (param('q') !== query.value.trim()) query.value = param('q');
  who.value = param('who');
  season.value = Number(param('season')) || 0;
}

watch(() => route.query, readUrl);

function showMore() {
  limit.value += PAGE_SIZE;
  void runSearch();
}

const input = ref<HTMLInputElement | null>(null);

function clearQuery() {
  query.value = '';
  input.value?.focus();
}

onKeyStroke('/', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  input.value?.focus();
});

onMounted(() => {
  readUrl();
  void load().then(runSearch);
  // A touch keyboard would cover the suggestions, so only a mouse and keyboard start in the field.
  if (!active.value && window.matchMedia('(hover: hover)').matches) input.value?.focus();
});

const speakerName = computed(
  () => speakerOptions.value.find(({ slug }) => slug === who.value)?.name ?? who.value,
);
/** What is on screen, such as `21 quotes by Dwight Schrute in season 2`. */
const summary = computed(() =>
  [
    total.value === 0 ? 'No quotes' : formatCount(total.value),
    total.value > 0 && (total.value === 1 ? 'quote' : 'quotes'),
    query.value.trim() && `matching "${query.value.trim()}"`,
    who.value && `by ${speakerName.value}`,
    season.value && `in season ${season.value}`,
  ]
    .filter(Boolean)
    .join(' '),
);

usePageMeta({
  title: 'Search',
  description: 'Search every quote from The Office (US) by words, speaker and season.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: 'Search' }]" />
    <div class="mx-auto max-w-3xl px-4 pb-10">
      <h1 class="sr-only">Search</h1>

      <form class="field" role="search" @submit.prevent="runSearch">
        <div class="box">
          <SearchIcon class="text-ink-faint size-5 shrink-0" aria-hidden="true" />
          <input
            id="page-search"
            ref="input"
            v-model="query"
            type="text"
            autocomplete="off"
            enterkeyhint="search"
            aria-label="Search quotes"
            placeholder="Search every quote"
          />
          <button v-if="query" type="button" aria-label="Clear search" @click="clearQuery">
            <XIcon class="size-5" />
          </button>
        </div>
      </form>

      <div v-if="ready" class="filters">
        <div class="speakers" role="group" aria-label="Speaker">
          <button
            v-for="speaker in speakers"
            :key="speaker.slug"
            type="button"
            class="chip"
            :aria-pressed="who === speaker.slug"
            @click="toggleSpeaker(speaker.slug)"
          >
            <span class="speaker-ink font-semibold" :style="{ '--speaker': speaker.color }">{{
              speaker.label
            }}</span>
            <span class="count">{{ formatCount(speaker.count) }}</span>
          </button>
          <SpeakerPicker v-model="who" :options="others" />
        </div>

        <div v-if="counted" class="seasons" role="group" aria-label="Season">
          <button
            v-for="{ number, count, share } in seasons"
            :key="number"
            type="button"
            :aria-label="`Season ${number}, ${formatCount(count)} ${count === 1 ? 'quote' : 'quotes'}`"
            :aria-pressed="season === number"
            :disabled="count === 0 && season !== number"
            @click="toggleSeason(number)"
          >
            <span class="count">{{ formatCount(count) }}</span>
            <span class="bar" :style="{ height: `${share * 2.25}rem` }" />
            <span>S{{ number }}</span>
          </button>
        </div>
      </div>

      <p v-if="error" class="text-rose mt-8">{{ error }}</p>

      <div v-else-if="!active" class="mt-8">
        <p class="prose-read">
          <template v-if="ready">
            Search {{ formatCount(totalQuotes) }} quotes, or pick someone to read everything they
            say.
          </template>
          <template v-else>Search quotes from every episode of The Office.</template>
        </p>
        <ul class="mt-4 flex flex-wrap gap-2">
          <li v-for="example in EXAMPLES" :key="example">
            <button type="button" class="chip" @click="query = example">{{ example }}</button>
          </li>
        </ul>
      </div>

      <p v-else-if="!settled" class="text-ink-muted mt-8">Searching...</p>

      <div
        v-else
        class="mt-6 transition-opacity"
        :class="{ 'opacity-60': pending }"
        :aria-busy="pending"
      >
        <ul v-if="entities.length > 0" class="mb-4 flex flex-wrap gap-x-6 gap-y-1">
          <li v-for="entity in entities" :key="entity.href" class="max-w-full">
            <NuxtLink :to="entity.href" class="entity">
              <UserIcon
                v-if="entity.kind === 'character'"
                class="text-ink-faint size-4 shrink-0"
                aria-label="Character"
              />
              <FilmIcon v-else class="text-ink-faint size-4 shrink-0" aria-label="Episode" />
              <span class="truncate">{{ entity.title }}</span>
              <span class="count">{{ entity.meta }}</span>
            </NuxtLink>
          </li>
        </ul>

        <p class="text-ink-muted flex flex-wrap gap-x-3">
          <span role="status">{{ summary }}</span>
          <button
            v-if="who || season"
            type="button"
            class="text-link cursor-pointer hover:underline"
            @click="clearFilters"
          >
            {{ query.trim() ? 'Clear filters' : 'Start over' }}
          </button>
        </p>

        <div class="results">
          <SearchResult
            v-for="group in groups"
            :key="group[0]!.id"
            :passages="group"
            :words="words"
          />
        </div>
        <button v-if="shown < total" type="button" class="more" @click="showMore">
          Show {{ formatCount(Math.min(PAGE_SIZE, total - shown)) }} more
          <span class="count">{{ formatCount(total - shown) }} left</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Follows the reader down the page, so refining never means scrolling back up. */
.field {
  position: sticky;
  top: var(--header-h);
  z-index: 10;
  margin: 0 -1rem;
  padding: 1.25rem 1rem 0.75rem;
  background: var(--sc-page);
}
.box {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0 0.5rem 0 1.1rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.625rem;
  background: var(--sc-surface);
}
.box:focus-within {
  border-color: var(--sc-link);
  box-shadow: 0 0 0 1px var(--sc-link);
}
.box input {
  flex: 1;
  min-width: 0;
  height: 3.25rem;
  font-size: 1.15rem;
  outline: none;
}
.box input::placeholder {
  color: var(--sc-faint);
}
.box button {
  padding: 0.6rem;
  color: var(--sc-muted);
  cursor: pointer;
}
.box button:hover {
  color: var(--sc-ink);
}

.speakers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  min-height: 2.25rem;
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.5rem;
  background: var(--sc-page);
  font-size: 0.95rem;
  color: var(--sc-ink);
  cursor: pointer;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}
.chip:hover {
  background: var(--sc-hover);
}
.chip:focus-visible,
.seasons button:focus-visible,
.more:focus-visible {
  outline: 2px solid var(--sc-link);
  outline-offset: 1px;
}
.chip[aria-pressed='true'] {
  border-color: var(--sc-link);
  background: var(--sc-link-soft);
}
.entity {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  min-height: 2rem;
  color: var(--sc-link);
}
.entity:hover {
  text-decoration: underline;
}
.count {
  flex: none;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  color: var(--sc-faint);
}

.seasons {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 0.25rem;
  margin-top: 1rem;
}
.seasons button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 0.2rem;
  height: 5.75rem;
  padding: 0.25rem 0 0.3rem;
  border-radius: 0.375rem;
  font-size: 0.85rem;
  color: var(--sc-muted);
  cursor: pointer;
}
.seasons button:hover:not(:disabled) {
  background: var(--sc-hover);
}
.seasons button[aria-pressed='true'] {
  background: var(--sc-link-soft);
  color: var(--sc-link);
}
.seasons button:disabled {
  opacity: 0.5;
  cursor: default;
}
.bar {
  width: min(60%, 2.5rem);
  min-height: 2px;
  border-radius: 2px;
  background: color-mix(in oklch, var(--sc-muted) 45%, transparent);
  transition: height 0.25s;
}
.seasons button[aria-pressed='true'] .bar {
  background: var(--sc-link);
}

.results {
  margin-top: 0.25rem;
}
.results > * + * {
  border-top: 1px solid var(--sc-rule);
}
.more {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.6rem;
  width: 100%;
  margin-top: 1rem;
  padding: 0.75rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.5rem;
  color: var(--sc-ink);
  cursor: pointer;
}
.more:hover {
  background: var(--sc-hover);
}

@media (max-width: 40rem) {
  /* One swipeable row, running off the edge to show there is more. */
  .speakers {
    flex-wrap: nowrap;
    margin: 0 -1rem;
    padding: 0.2rem 1rem;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .speakers > * {
    flex: none;
  }
  .chip {
    min-height: 2.5rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .bar {
    transition: none;
  }
}
</style>
