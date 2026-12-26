<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { onKeyStroke, useDebounceFn } from '@vueuse/core';
import { SearchIcon, XIcon } from 'lucide-vue-next';
import SearchDropdown from '@/components/features/SearchDropdown.vue';
import type { EntityResult, QuoteSearchResult } from '@/composables/useQuoteSearch';

const router = useRouter();
const { load, search, pending } = useQuoteSearch();

const query = ref('');
const characters = ref<EntityResult[]>([]);
const episodes = ref<EntityResult[]>([]);
const results = ref<QuoteSearchResult[]>([]);
const terms = ref<string[]>([]);
const open = ref(false);
const mobileOpen = ref(false);
const activeIndex = ref(-1);
const mobileInput = ref<HTMLInputElement | null>(null);
const desktopInput = ref<HTMLInputElement | null>(null);

/** Hrefs in the order the dropdown renders them, so arrow keys traverse every option. */
const navHrefs = computed(() => [
  ...characters.value.map((c) => c.href),
  ...episodes.value.map((e) => e.href),
  ...results.value.map((r) => r.href),
]);

let warmedUp = false;
function warmUp() {
  if (warmedUp) return;
  warmedUp = true;
  void load();
}

function clearResults() {
  characters.value = [];
  episodes.value = [];
  results.value = [];
  terms.value = [];
  activeIndex.value = -1;
}

const runSearch = useDebounceFn(async (term: string) => {
  const response = await search(term, { limit: 8 });
  if (response.stale) return;
  characters.value = response.characters;
  episodes.value = response.episodes;
  results.value = response.results;
  terms.value = response.terms;
  activeIndex.value = -1;
}, 200);

function handleInput(event: Event) {
  warmUp();
  const value = (event.target as HTMLInputElement).value;
  query.value = value;
  const trimmed = value.trim();
  open.value = true;
  if (!trimmed) {
    clearResults();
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

function navigate(href: string) {
  open.value = false;
  mobileOpen.value = false;
  activeIndex.value = -1;
  void router.push(href);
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
  const count = navHrefs.value.length;
  if (event.key === 'ArrowDown') {
    if (count === 0) return;
    event.preventDefault();
    open.value = true;
    activeIndex.value = (activeIndex.value + 1) % count;
  } else if (event.key === 'ArrowUp') {
    if (count === 0) return;
    event.preventDefault();
    open.value = true;
    activeIndex.value = activeIndex.value <= 0 ? count - 1 : activeIndex.value - 1;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const href = activeIndex.value >= 0 ? navHrefs.value[activeIndex.value] : undefined;
    if (href) navigate(href);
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

onKeyStroke('/', (event) => {
  const target = event.target as HTMLElement;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
  event.preventDefault();
  if (desktopInput.value?.offsetParent) desktopInput.value.focus();
  else openMobile();
});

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
  <div class="relative hidden md:block" @focusout="handleFocusOut">
    <input
      id="search-input"
      ref="desktopInput"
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
      class="border-rule bg-surface text-ink placeholder:text-ink-faint focus:border-link focus:ring-link w-72 rounded-lg border py-2 pr-4 pl-10 text-sm shadow-sm transition-colors outline-none focus:ring-1"
      @input="handleInput"
      @focus="handleFocus"
      @keydown="handleKeydown"
    />
    <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
      <SearchIcon class="text-ink-muted size-5" />
    </div>
    <kbd
      v-if="query === ''"
      aria-hidden="true"
      class="border-rule text-ink-muted pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border px-1.5 font-sans text-xs leading-5 [input:focus~&]:hidden"
      >/</kbd
    >

    <ul
      v-if="showDropdown"
      id="search-listbox"
      role="listbox"
      class="border-rule bg-surface absolute z-50 mt-2 w-full overflow-hidden rounded-lg border shadow-lg"
    >
      <SearchDropdown
        id-prefix="search-option"
        :pending="pending"
        :characters="characters"
        :episodes="episodes"
        :quotes="results"
        :terms="terms"
        :active-index="activeIndex"
        :query="query"
        @select="navigate"
        @set-active="setActive"
      />
    </ul>
  </div>

  <button
    type="button"
    aria-label="Search"
    class="text-ink-muted hover:bg-hover hover:text-ink rounded-md p-2 md:hidden"
    @click="openMobile"
  >
    <SearchIcon class="size-6" />
  </button>

  <Teleport to="body">
    <div v-if="mobileOpen" class="bg-surface fixed inset-0 z-50 flex flex-col md:hidden">
      <div class="border-rule flex items-center gap-2 border-b px-4 py-3">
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
            class="border-rule bg-surface text-ink placeholder:text-ink-faint focus:border-link focus:ring-link w-full rounded-lg border py-2 pr-4 pl-10 text-sm shadow-sm transition-colors outline-none focus:ring-1"
            @input="handleInput"
            @keydown="handleKeydown"
          />
          <div class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <SearchIcon class="text-ink-muted size-5" />
          </div>
        </div>
        <button
          type="button"
          aria-label="Close search"
          class="text-ink-muted hover:bg-hover shrink-0 rounded-md p-2"
          @click="closeMobile"
        >
          <XIcon class="size-6" />
        </button>
      </div>

      <ul
        id="search-listbox-mobile"
        role="listbox"
        class="divide-rule flex-1 divide-y overflow-y-auto"
      >
        <SearchDropdown
          id-prefix="search-option-mobile"
          :pending="pending"
          :characters="characters"
          :episodes="episodes"
          :quotes="results"
          :terms="terms"
          :active-index="activeIndex"
          :query="query"
          @select="navigate"
          @set-active="setActive"
        />
      </ul>
    </div>
  </Teleport>
</template>
