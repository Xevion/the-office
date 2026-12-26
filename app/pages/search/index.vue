<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { FilmIcon, UserIcon } from 'lucide-vue-next';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import SearchResult from '@/components/features/SearchResult.vue';
import { formatCount } from '@/lib/utils';
import type { EntityResult, QuoteSearchResult } from '@/composables/useQuoteSearch';

const PAGE_SIZE = 30;

const route = useRoute();
const router = useRouter();
const { load, search, pending, error, ready, totalQuotes, speakerOptions } = useQuoteSearch();

function param(name: string): string {
  const value = route.query[name];
  return typeof value === 'string' ? value : '';
}

// Filled in from the URL once mounted, because the page is built without a query string.
const query = ref('');
const who = ref('');
const season = ref(0);
const limit = ref(PAGE_SIZE);

const results = ref<QuoteSearchResult[]>([]);
const total = ref(0);
const seasonCounts = ref<Record<number, number>>({});
const characters = ref<EntityResult[]>([]);
const episodes = ref<EntityResult[]>([]);
const terms = ref<string[]>([]);
/** True once results on screen belong to a finished search, so refining never blanks the page. */
const settled = ref(false);

const active = computed(() => query.value.trim() !== '' || who.value !== '');
const entities = computed(() =>
  who.value || season.value ? [] : [...characters.value, ...episodes.value],
);
const seasons = Array.from({ length: 9 }, (_, i) => i + 1);

async function runSearch() {
  if (!active.value) return;
  const response = await search(query.value.trim(), {
    limit: limit.value,
    who: who.value || undefined,
    season: season.value || undefined,
  });
  if (response.stale) return;
  results.value = response.results;
  total.value = response.total;
  seasonCounts.value = response.seasonCounts;
  characters.value = response.characters;
  episodes.value = response.episodes;
  terms.value = response.terms;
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

onMounted(() => {
  readUrl();
  void load().then(runSearch);
});

const speakerName = computed(
  () => speakerOptions.value.find(({ slug }) => slug === who.value)?.name ?? who.value,
);
const noResults = computed(() => {
  const wanted = [
    query.value.trim() && `"${query.value.trim()}"`,
    who.value && `by ${speakerName.value}`,
    season.value && `in season ${season.value}`,
  ];
  return `No quotes match ${wanted.filter(Boolean).join(' ')}.`;
});

usePageMeta({
  title: 'Search',
  description: 'Search every quote from The Office (US) by words, speaker and season.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: 'Search' }]" />
    <div class="mx-auto max-w-3xl px-4 py-6">
      <h1 class="page-title">Search</h1>

      <input
        v-model="query"
        type="search"
        aria-label="Search quotes"
        placeholder="Search quotes..."
        class="border-rule focus:border-link focus:ring-link mt-4 w-full rounded-lg border px-4 py-3 text-base focus:ring-1 focus:outline-none"
        @keydown.enter="runSearch"
      />

      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm">
        <select
          v-model="who"
          aria-label="Speaker"
          class="border-rule bg-surface text-ink focus:border-link focus:ring-link rounded-lg border px-3 py-2 focus:ring-1 focus:outline-none"
        >
          <option value="">Anyone</option>
          <option v-if="who && !ready" :value="who">{{ who }}</option>
          <option v-for="option in speakerOptions" :key="option.slug" :value="option.slug">
            {{ option.name }}
          </option>
        </select>

        <fieldset class="flex flex-wrap items-center gap-1">
          <legend class="sr-only">Season</legend>
          <label v-for="number in [0, ...seasons]" :key="number" class="season-chip">
            <input v-model="season" type="radio" name="season" :value="number" class="sr-only" />
            <template v-if="number === 0">All seasons</template>
            <template v-else>
              <span class="sr-only">Season</span>{{ number }}
              <span v-if="settled && active" class="text-xs opacity-75">
                {{ formatCount(seasonCounts[number] ?? 0) }}
              </span>
            </template>
          </label>
        </fieldset>
      </div>

      <div v-if="!active" class="text-ink-muted mt-12 text-center">
        <p v-if="ready">
          Search across {{ formatCount(totalQuotes) }} quotes, or pick a speaker to read everything
          they say.
        </p>
        <p v-else>Search quotes from every episode of The Office.</p>
      </div>

      <div v-else-if="error" class="text-rose mt-8 text-center text-sm">
        {{ error }}
      </div>

      <div v-else-if="!settled" class="text-ink-muted mt-8 text-center text-sm">Searching...</div>

      <div
        v-else
        class="mt-6 space-y-6 transition-opacity"
        :class="{ 'opacity-60': pending }"
        :aria-busy="pending"
      >
        <div v-if="entities.length > 0" class="grid gap-2 sm:grid-cols-2">
          <NuxtLink
            v-for="entity in entities"
            :key="entity.href"
            :to="entity.href"
            class="border-rule bg-surface hover:border-link flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors hover:shadow-sm"
          >
            <UserIcon v-if="entity.kind === 'character'" class="text-ink-faint size-5 shrink-0" />
            <FilmIcon v-else class="text-ink-faint size-5 shrink-0" />
            <span class="text-ink min-w-0 flex-1 truncate">{{ entity.title }}</span>
            <span class="text-ink-faint shrink-0 text-xs tabular-nums">{{ entity.meta }}</span>
          </NuxtLink>
        </div>

        <div>
          <p class="text-ink-muted mb-3 text-sm" role="status">
            <template v-if="total === 0">{{ noResults }}</template>
            <template v-else>
              {{ formatCount(total) }} {{ total === 1 ? 'quote' : 'quotes' }}
            </template>
          </p>
          <div class="space-y-3">
            <SearchResult
              v-for="result in results"
              :key="result.id"
              :result="result"
              :terms="terms"
            />
          </div>
          <button
            v-if="results.length < total"
            type="button"
            class="border-rule bg-surface text-ink hover:border-link mt-4 w-full cursor-pointer rounded-lg border px-4 py-3 text-sm transition-colors"
            @click="showMore"
          >
            Show more ({{ formatCount(total - results.length) }} left)
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.season-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  padding: 0.35rem 0.6rem;
  border-radius: 0.375rem;
  color: var(--sc-muted);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.season-chip:hover {
  background: var(--sc-hover);
  color: var(--sc-ink);
}
.season-chip:has(input:checked) {
  background: var(--sc-link-soft);
  color: var(--sc-link);
}
.season-chip:has(input:focus-visible) {
  outline: 2px solid var(--sc-link);
}
</style>
