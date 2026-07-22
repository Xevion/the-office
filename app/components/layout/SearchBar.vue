<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { Loader2Icon, SearchIcon, XIcon } from 'lucide-vue-next';
import type { QuoteSearchResult } from '@/composables/useQuoteSearch';

const router = useRouter();
const { load, search, pending } = useQuoteSearch();

const query = ref('');
const results = ref<QuoteSearchResult[]>([]);
const open = ref(false);
const mobileOpen = ref(false);
const activeIndex = ref(-1);
const mobileInput = ref<HTMLInputElement | null>(null);

let warmedUp = false;
function warmUp() {
  if (warmedUp) return;
  warmedUp = true;
  void load();
}

const runSearch = useDebounceFn(async (term: string) => {
  const response = await search(term, { limit: 8 });
  if (response.stale) return;
  results.value = response.results;
  activeIndex.value = -1;
}, 200);

function handleInput(event: Event) {
  warmUp();
  const value = (event.target as HTMLInputElement).value;
  query.value = value;
  const trimmed = value.trim();
  open.value = true;
  if (!trimmed) {
    results.value = [];
    activeIndex.value = -1;
    return;
  }
  void runSearch(trimmed);
}

function handleFocus() {
  warmUp();
  if (query.value.trim()) open.value = true;
}

function handleFocusOut(event: FocusEvent) {
  const container = event.currentTarget as HTMLElement;
  const next = event.relatedTarget as Node | null;
  if (!next || !container.contains(next)) {
    open.value = false;
    activeIndex.value = -1;
  }
}

function selectResult(result: QuoteSearchResult) {
  open.value = false;
  mobileOpen.value = false;
  activeIndex.value = -1;
  void router.push(result.href);
}

function submitQuery() {
  const trimmed = query.value.trim();
  if (!trimmed) return;
  open.value = false;
  mobileOpen.value = false;
  void router.push({ path: '/search', query: { q: trimmed } });
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    if (results.value.length === 0) return;
    event.preventDefault();
    open.value = true;
    activeIndex.value = (activeIndex.value + 1) % results.value.length;
  } else if (event.key === 'ArrowUp') {
    if (results.value.length === 0) return;
    event.preventDefault();
    open.value = true;
    activeIndex.value = activeIndex.value <= 0 ? results.value.length - 1 : activeIndex.value - 1;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const active = activeIndex.value >= 0 ? results.value[activeIndex.value] : undefined;
    if (active) selectResult(active);
    else submitQuery();
  } else if (event.key === 'Escape' && (open.value || mobileOpen.value)) {
    event.preventDefault();
    open.value = false;
    mobileOpen.value = false;
    activeIndex.value = -1;
    (event.target as HTMLElement).blur();
  }
}

function openMobile() {
  warmUp();
  mobileOpen.value = true;
}

function closeMobile() {
  mobileOpen.value = false;
  open.value = false;
  activeIndex.value = -1;
}

watch(mobileOpen, (value) => {
  if (value) void nextTick(() => mobileInput.value?.focus());
});

const activeOptionId = computed(() =>
  activeIndex.value >= 0 ? `search-option-${activeIndex.value}` : undefined,
);
const activeOptionIdMobile = computed(() =>
  activeIndex.value >= 0 ? `search-option-mobile-${activeIndex.value}` : undefined,
);
const showDropdown = computed(() => open.value && query.value.trim() !== '');
</script>

<template>
  <div class="relative" @focusout="handleFocusOut">
    <input
      id="search-input"
      :value="query"
      type="text"
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      aria-label="Search quotes, characters, and episodes"
      :aria-expanded="showDropdown"
      aria-controls="search-listbox"
      :aria-activedescendant="activeOptionId"
      autocomplete="off"
      placeholder="Quotes, characters, episodes..."
      class="w-72 rounded-lg border border-gray-400 py-2 pr-4 pl-10 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
      @input="handleInput"
      @focus="handleFocus"
      @keydown="handleKeydown"
    />
    <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
      <SearchIcon class="size-5 text-gray-500" />
    </div>

    <ul
      v-if="showDropdown"
      id="search-listbox"
      role="listbox"
      class="absolute z-50 mt-2 w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
    >
      <li v-if="pending" class="flex items-center gap-2 px-4 py-3 text-sm text-gray-500">
        <Loader2Icon class="size-4 animate-spin" />
        Searching...
      </li>
      <template v-else-if="results.length > 0">
        <li
          v-for="(result, index) in results"
          :id="`search-option-${index}`"
          :key="result.id"
          role="option"
          :aria-selected="index === activeIndex"
          class="cursor-pointer px-4 py-2"
          :class="index === activeIndex ? 'bg-blue-50' : 'hover:bg-gray-50'"
          @mousedown.prevent="selectResult(result)"
          @mouseenter="activeIndex = index"
        >
          <p class="truncate text-sm text-gray-800">{{ result.text }}</p>
          <p class="mt-0.5 truncate text-xs text-gray-500">
            {{ result.speaker }} - S{{ result.seasonNumber }}E{{ result.episodeNumber }}
            {{ result.episodeTitle }}
          </p>
        </li>
      </template>
      <li v-else class="px-4 py-3 text-sm text-gray-500">No quotes found.</li>
    </ul>
  </div>

  <Teleport to="body">
    <button
      type="button"
      aria-label="Search"
      class="fixed top-0 right-0 z-40 flex h-24 items-center pr-4 md:hidden"
      @click="openMobile"
    >
      <SearchIcon class="size-5 text-gray-600" />
    </button>

    <div v-if="mobileOpen" class="fixed inset-0 z-50 flex flex-col bg-white md:hidden">
      <div class="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
        <div class="relative flex-1">
          <input
            id="search-input-mobile"
            ref="mobileInput"
            :value="query"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-label="Search quotes, characters, and episodes"
            :aria-expanded="query.trim() !== ''"
            aria-controls="search-listbox-mobile"
            :aria-activedescendant="activeOptionIdMobile"
            autocomplete="off"
            placeholder="Quotes, characters, episodes..."
            class="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-10 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
            @input="handleInput"
            @keydown="handleKeydown"
          />
          <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <SearchIcon class="size-5 text-gray-500" />
          </div>
        </div>
        <button
          type="button"
          aria-label="Close search"
          class="shrink-0 rounded-md p-2 text-gray-600 hover:bg-gray-100"
          @click="closeMobile"
        >
          <XIcon class="size-6" />
        </button>
      </div>

      <ul
        id="search-listbox-mobile"
        role="listbox"
        class="flex-1 divide-y divide-gray-100 overflow-y-auto"
      >
        <li v-if="pending" class="flex items-center gap-2 px-4 py-3 text-sm text-gray-500">
          <Loader2Icon class="size-4 animate-spin" />
          Searching...
        </li>
        <template v-else-if="results.length > 0">
          <li
            v-for="(result, index) in results"
            :id="`search-option-mobile-${index}`"
            :key="result.id"
            role="option"
            :aria-selected="index === activeIndex"
            class="px-4 py-3"
            :class="index === activeIndex ? 'bg-blue-50' : ''"
            @mousedown.prevent="selectResult(result)"
          >
            <p class="text-sm text-gray-800">{{ result.text }}</p>
            <p class="mt-0.5 text-xs text-gray-500">
              {{ result.speaker }} - S{{ result.seasonNumber }}E{{ result.episodeNumber }}
              {{ result.episodeTitle }}
            </p>
          </li>
        </template>
        <li v-else-if="query.trim()" class="px-4 py-3 text-sm text-gray-500">
          No quotes found for "{{ query }}".
        </li>
      </ul>
    </div>
  </Teleport>
</template>
