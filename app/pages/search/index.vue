<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import SearchResult from '@/components/features/SearchResult.vue';
import { formatCount } from '@/lib/utils';
import type { QuoteSearchResult } from '@/composables/useQuoteSearch';

const route = useRoute();
const router = useRouter();
const { load, search, pending, error, ready, totalQuotes } = useQuoteSearch();

function queryParam(): string {
  const value = route.query.q;
  return typeof value === 'string' ? value : '';
}

const query = ref(queryParam());
const results = ref<QuoteSearchResult[]>([]);
const terms = ref<string[]>([]);
const hasSearched = ref(false);

async function runSearch(term: string) {
  hasSearched.value = true;
  const response = await search(term, { limit: 30 });
  if (response.stale) return;
  results.value = response.results;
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
  () => hasSearched.value && query.value.trim() !== '' && results.value.length === 0,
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
      <h1 class="font-display text-3xl text-gray-900">Search</h1>

      <input
        v-model="query"
        type="search"
        placeholder="Search quotes..."
        class="mt-4 w-full rounded-lg border border-gray-300 px-4 py-3 text-base focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-none"
        @keydown.enter="onEnter"
      />

      <div v-if="showEmptyPrompt" class="mt-12 text-center text-gray-500">
        <p v-if="ready">Search across {{ formatCount(totalQuotes) }} quotes from every episode.</p>
        <p v-else>Search quotes from every episode of The Office.</p>
      </div>

      <div v-else-if="pending" class="mt-8 text-center text-sm text-gray-500">Searching...</div>

      <div v-else-if="error" class="mt-8 text-center text-sm text-red-600">
        {{ error }}
      </div>

      <div v-else-if="showNoResults" class="mt-8 text-center text-sm text-gray-500">
        No quotes match "{{ query }}".
      </div>

      <div v-else class="mt-6">
        <p class="mb-3 text-sm text-gray-500">
          {{ formatCount(results.length) }} {{ results.length === 1 ? 'result' : 'results' }}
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
</template>
