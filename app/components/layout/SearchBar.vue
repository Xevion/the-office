<script setup lang="ts">
import { computed, h, nextTick, ref, watch } from 'vue';
import type { FunctionalComponent } from 'vue';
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

function setActive(index: number) {
  activeIndex.value = index;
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

interface ResultOptionsProps {
  idPrefix: string;
  pending: boolean;
  results: QuoteSearchResult[];
  activeIndex: number;
  query: string;
  selectResult: (result: QuoteSearchResult) => void;
  setActive: (index: number) => void;
}

/** The single source of truth for dropdown option rows, shared by desktop and mobile. */
const ResultOptions: FunctionalComponent<ResultOptionsProps> = (props) => {
  if (props.pending) {
    return h('li', { class: 'flex items-center gap-2 px-4 py-3 text-sm text-gray-500' }, [
      h(Loader2Icon, { class: 'size-4 animate-spin' }),
      'Searching...',
    ]);
  }

  if (props.results.length > 0) {
    return props.results.map((result, index) =>
      h(
        'li',
        {
          key: result.id,
          id: `${props.idPrefix}-${index}`,
          role: 'option',
          'aria-selected': index === props.activeIndex,
          class: [
            'cursor-pointer px-4 py-2',
            index === props.activeIndex ? 'bg-blue-50' : 'hover:bg-gray-50',
          ],
          onMousedown: (event: MouseEvent) => {
            event.preventDefault();
            props.selectResult(result);
          },
          onMouseenter: () => props.setActive(index),
        },
        [
          h('p', { class: 'truncate text-sm text-gray-800' }, result.text),
          h(
            'p',
            { class: 'mt-0.5 truncate text-xs text-gray-500' },
            `${result.speaker} - S${result.seasonNumber}E${result.episodeNumber} ${result.episodeTitle}`,
          ),
        ],
      ),
    );
  }

  if (props.query.trim() !== '') {
    return h(
      'li',
      { class: 'px-4 py-3 text-sm text-gray-500' },
      `No quotes found for "${props.query}".`,
    );
  }

  return null;
};
ResultOptions.props = [
  'idPrefix',
  'pending',
  'results',
  'activeIndex',
  'query',
  'selectResult',
  'setActive',
];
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
      class="w-72 rounded-lg border border-gray-200 bg-white py-2 pr-4 pl-10 text-sm text-gray-800 shadow-sm transition-colors outline-none placeholder:text-gray-400 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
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
      <ResultOptions
        id-prefix="search-option"
        :pending="pending"
        :results="results"
        :active-index="activeIndex"
        :query="query"
        :select-result="selectResult"
        :set-active="setActive"
      />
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
            class="w-full rounded-lg border border-gray-200 bg-white py-2 pr-4 pl-10 text-sm text-gray-800 shadow-sm transition-colors outline-none placeholder:text-gray-400 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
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
        <ResultOptions
          id-prefix="search-option-mobile"
          :pending="pending"
          :results="results"
          :active-index="activeIndex"
          :query="query"
          :select-result="selectResult"
          :set-active="setActive"
        />
      </ul>
    </div>
  </Teleport>
</template>
