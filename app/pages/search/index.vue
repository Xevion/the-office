<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { FilmIcon, UserIcon } from 'lucide-vue-next';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import SearchResult from '@/components/features/SearchResult.vue';
import { formatCount } from '@/lib/utils';
import type { EntityResult, QuoteSearchResult } from '@/composables/useQuoteSearch';

const route = useRoute();
const router = useRouter();
const { load, search, pending, error, ready, totalQuotes } = useQuoteSearch();

function queryParam(): string {
  const value = route.query.q;
  return typeof value === 'string' ? value : '';
}

const query = ref(queryParam());
const results = ref<QuoteSearchResult[]>([]);
const characters = ref<EntityResult[]>([]);
const episodes = ref<EntityResult[]>([]);
const terms = ref<string[]>([]);
const hasSearched = ref(false);

const entities = computed(() => [...characters.value, ...episodes.value]);

async function runSearch(term: string) {
  hasSearched.value = true;
  const response = await search(term, { limit: 30 });
  if (response.stale) return;
  results.value = response.results;
  characters.value = response.characters;
  episodes.value = response.episodes;
  terms.value = response.terms;
}

const debouncedSearch = useDebounceFn(runSearch, 250);

watch(query, (value) => {
  const trimmed = value.trim();
  if (queryParam() !== trimmed) {
    void router.replace({ query: { ...route.query, q: trimmed || undefined } });
  }
  if (!trimmed) {
    results.value = [];
    characters.value = [];
    episodes.value = [];
    hasSearched.value = false;
    return;
  }
  void debouncedSearch(trimmed);
});

watch(
  () => route.query.q,
  () => {
    const fromRoute = queryParam();
    if (fromRoute !== query.value) query.value = fromRoute;
  },
);

function onEnter() {
  const trimmed = query.value.trim();
  if (trimmed) void runSearch(trimmed);
}

onMounted(() => {
  void load();
  const trimmed = query.value.trim();
  if (trimmed) void runSearch(trimmed);
});

const showEmptyPrompt = computed(() => !hasSearched.value && query.value.trim() === '');
const showNoResults = computed(
  () =>
    hasSearched.value &&
    query.value.trim() !== '' &&
    results.value.length === 0 &&
    entities.value.length === 0,
);

useSeoMeta({
  title: 'Search - The Office',
  description: 'Search every quote from The Office.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: 'Search' }]" />
    <div class="mx-auto max-w-3xl px-4 py-6">
      <h1 class="font-display text-ink text-3xl">Search</h1>

      <input
        v-model="query"
        type="search"
        placeholder="Search quotes..."
        class="border-rule focus:border-link focus:ring-link mt-4 w-full rounded-lg border px-4 py-3 text-base focus:ring-1 focus:outline-none"
        @keydown.enter="onEnter"
      />

      <div v-if="showEmptyPrompt" class="text-ink-muted mt-12 text-center">
        <p v-if="ready">Search across {{ formatCount(totalQuotes) }} quotes from every episode.</p>
        <p v-else>Search quotes from every episode of The Office.</p>
      </div>

      <div v-else-if="pending" class="text-ink-muted mt-8 text-center text-sm">Searching...</div>

      <div v-else-if="error" class="text-rose mt-8 text-center text-sm">
        {{ error }}
      </div>

      <div v-else-if="showNoResults" class="text-ink-muted mt-8 text-center text-sm">
        No quotes match "{{ query }}".
      </div>

      <div v-else class="mt-6 space-y-6">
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

        <div v-if="results.length > 0">
          <p class="text-ink-muted mb-3 text-sm">
            {{ formatCount(results.length) }} {{ results.length === 1 ? 'quote' : 'quotes' }}
          </p>
          <div class="space-y-3">
            <SearchResult
              v-for="result in results"
              :key="result.id"
              :result="result"
              :terms="terms"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
