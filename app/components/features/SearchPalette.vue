<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useDebounceFn, useLocalStorage } from '@vueuse/core';
import { ArrowRightIcon, FilmIcon, HistoryIcon, SearchIcon, UserIcon, XIcon } from '@lucide/vue';
import QuoteText from '@/components/features/QuoteText.vue';
import { formatCount } from '@/lib/utils';
import type {
  EntityResult,
  QuoteSearchResponse,
  QuoteSearchResult,
} from '@/composables/useQuoteSearch';

const RECENT_LIMIT = 4;

const router = useRouter();
const { load, search, error, cast } = useQuoteSearch();

const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
/** The list renders only once opened, since it depends on this browser's own history. */
const opened = ref(false);
const query = ref('');
const response = ref<QuoteSearchResponse | null>(null);
/** The text `response` answers, which trails `query` while typing. */
const answered = ref('');
/** Highlighted option, or -1 before anything is typed, when Enter has nothing to act on. */
const active = ref(-1);
const recent = useLocalStorage<string[]>('recent-searches', []);

type Option = { key: string; to: string; search?: string } & (
  | { kind: 'all'; total: number }
  | { kind: 'recent' }
  | { kind: 'speaker'; label: string; color?: string; lines: number }
  | { kind: 'entity'; entity: EntityResult }
  | { kind: 'quote'; quote: QuoteSearchResult }
);

interface Group {
  title: string | null;
  options: Option[];
}

const searchPath = (q: string) => `/search?q=${encodeURIComponent(q)}`;
const text = computed(() => query.value.trim());

const suggestions = computed<Group[]>(() => [
  {
    title: 'Recent',
    options: recent.value.map((q) => ({
      kind: 'recent' as const,
      key: `r-${q}`,
      to: searchPath(q),
      search: q,
    })),
  },
  {
    title: 'Everything said by',
    options: cast.value.map(({ slug, label, color, lines }) => ({
      kind: 'speaker' as const,
      key: `s-${slug}`,
      to: `/search?who=${slug}`,
      label,
      color,
      lines,
    })),
  },
]);

const matches = computed<Group[]>(() => {
  const found = response.value;
  if (!found) return [];
  const q = answered.value;
  const entity = (result: EntityResult): Option => ({
    kind: 'entity',
    key: result.href,
    to: result.href,
    search: q,
    entity: result,
  });
  return [
    {
      title: null,
      options:
        found.total > 0
          ? [{ kind: 'all', key: 'all', to: searchPath(q), search: q, total: found.total }]
          : [],
    },
    {
      title: 'Characters and episodes',
      options: [...found.characters, ...found.episodes].map(entity),
    },
    {
      title: 'Quotes',
      options: found.results.map((quote) => ({
        kind: 'quote',
        key: `q-${quote.id}`,
        to: quote.href,
        search: q,
        quote,
      })),
    },
  ];
});

const groups = computed(() => {
  let index = 0;
  return (text.value ? matches.value : suggestions.value)
    .filter(({ options }) => options.length > 0)
    .map(({ title, options }) => ({
      title,
      options: options.map((option) => ({ option, index: index++ })),
    }));
});
const options = computed(() => groups.value.flatMap((group) => group.options));
const nothing = computed(
  () => text.value !== '' && response.value !== null && options.value.length === 0,
);

const runSearch = useDebounceFn(async () => {
  const wanted = text.value;
  if (!wanted) return;
  const found = await search(wanted, { limit: 8 });
  if (found.stale || !text.value) return;
  response.value = found;
  answered.value = wanted;
  active.value = 0;
}, 150);

watch(text, (value) => {
  active.value = value ? 0 : -1;
  if (!value) response.value = null;
  else void runSearch();
});

function open() {
  opened.value = true;
  if (!dialog.value?.open) dialog.value?.showModal();
  input.value?.focus();
  input.value?.select();
  void load();
}

function close() {
  dialog.value?.close();
}

function go(to: string, searched?: string) {
  if (searched) {
    recent.value = [searched, ...recent.value.filter((q) => q !== searched)].slice(0, RECENT_LIMIT);
  }
  close();
  void router.push(to);
}

function submit() {
  // The list may still answer the previous text, so an early Enter searches for what was typed.
  if (text.value && answered.value !== text.value) {
    go(searchPath(text.value), text.value);
    return;
  }
  const picked = options.value[active.value]?.option;
  if (picked) go(picked.to, picked.search);
}

function move(step: number) {
  const count = options.value.length;
  if (count === 0) return;
  active.value =
    active.value < 0 ? (step > 0 ? 0 : count - 1) : (active.value + step + count) % count;
  void nextTick(() =>
    document.getElementById(`search-option-${active.value}`)?.scrollIntoView({ block: 'nearest' }),
  );
}

function clear() {
  query.value = '';
  input.value?.focus();
}

defineExpose({ open });
</script>

<template>
  <dialog ref="dialog" class="palette" aria-label="Search" @click.self="close">
    <form class="panel" role="search" @submit.prevent="submit">
      <div class="field">
        <SearchIcon class="text-ink-faint size-5 shrink-0" aria-hidden="true" />
        <input
          id="search-input"
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-label="Search quotes, characters and episodes"
          aria-controls="search-listbox"
          aria-expanded="true"
          :aria-activedescendant="
            active >= 0 && options.length ? `search-option-${active}` : undefined
          "
          autocomplete="off"
          enterkeyhint="search"
          placeholder="Search quotes, characters, episodes"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
        />
        <button v-if="query" type="button" class="quiet" @click="clear">Clear</button>
        <button type="button" class="quiet icon" aria-label="Close search" @click="close">
          <XIcon class="size-5" />
        </button>
      </div>

      <div v-if="opened" id="search-listbox" role="listbox" aria-label="Results" class="list">
        <p v-if="error" class="note text-rose">{{ error }}</p>
        <p v-else-if="nothing" class="note">Nothing matches "{{ answered }}".</p>
        <p v-else-if="text && !response" class="note">Searching...</p>

        <div
          v-for="group in groups"
          :key="group.title ?? 'all'"
          role="group"
          :aria-label="group.title ?? undefined"
          class="group"
          :class="{ people: group.options[0]?.option.kind === 'speaker' }"
        >
          <p v-if="group.title" class="title">{{ group.title }}</p>
          <div
            v-for="{ option, index } in group.options"
            :id="`search-option-${index}`"
            :key="option.key"
            role="option"
            :aria-selected="index === active"
            class="option"
            :class="[option.kind, { active: index === active }]"
            @click="go(option.to, option.search)"
            @mousemove="active = index"
          >
            <template v-if="option.kind === 'all'">
              <SearchIcon class="lead" aria-hidden="true" />
              <span>
                {{ option.total === 1 ? 'Show the 1 quote' : 'Show all' }}
                <template v-if="option.total > 1">{{ formatCount(option.total) }} quotes</template>
                for "{{ answered }}"
              </span>
              <ArrowRightIcon class="lead ml-auto" aria-hidden="true" />
            </template>

            <template v-else-if="option.kind === 'recent'">
              <HistoryIcon class="lead" aria-hidden="true" />
              <span class="truncate">{{ option.search }}</span>
            </template>

            <template v-else-if="option.kind === 'speaker'">
              <span class="speaker-ink font-semibold" :style="{ '--speaker': option.color }">{{
                option.label
              }}</span>
              <span class="meta">{{ formatCount(option.lines) }}</span>
            </template>

            <template v-else-if="option.kind === 'entity'">
              <UserIcon v-if="option.entity.kind === 'character'" class="lead" aria-hidden="true" />
              <FilmIcon v-else class="lead" aria-hidden="true" />
              <span class="truncate">{{ option.entity.title }}</span>
              <span class="meta ml-auto">{{ option.entity.meta }}</span>
            </template>

            <template v-else>
              <QuoteText
                :text="option.quote.text"
                :terms="response?.terms"
                :max-chars="130"
                class="said"
              />
              <span class="meta">
                <span
                  class="speaker-ink font-semibold"
                  :style="{ '--speaker': option.quote.color }"
                  >{{ option.quote.speaker }}</span
                >
                in {{ option.quote.episodeTitle }}, S{{ option.quote.seasonNumber }}E{{
                  option.quote.episodeNumber
                }}
              </span>
            </template>
          </div>
        </div>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.palette {
  width: min(42rem, 100vw - 2rem);
  max-width: none;
  max-height: none;
  margin: min(10vh, 6rem) auto auto;
  border: 1px solid var(--sc-rule);
  border-radius: 0.75rem;
  background: var(--sc-surface);
  color: var(--sc-ink);
  box-shadow: 0 1.5rem 4rem rgb(0 0 0 / 0.35);
  overflow: hidden;
}
.palette::backdrop {
  background: rgb(0 0 0 / 0.5);
}
.panel {
  display: flex;
  flex-direction: column;
  max-height: min(40rem, 80vh);
}
.field {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem 0.5rem 1.1rem;
  border-bottom: 1px solid var(--sc-rule);
}
.field input {
  flex: 1;
  min-width: 0;
  height: 2.75rem;
  font-size: 1.1rem;
  outline: none;
}
.field input::placeholder {
  color: var(--sc-faint);
}
.quiet {
  flex: none;
  padding: 0.4rem 0.6rem;
  border-radius: 0.375rem;
  font-size: 0.9rem;
  color: var(--sc-muted);
  cursor: pointer;
}
.quiet:hover {
  background: var(--sc-hover);
  color: var(--sc-ink);
}
.list {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.5rem;
}
.note {
  padding: 0.75rem;
  color: var(--sc-muted);
}
.group + .group {
  margin-top: 0.5rem;
}
.title {
  padding: 0.4rem 0.65rem 0.3rem;
  font-size: 0.85rem;
  color: var(--sc-faint);
}
.option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.5rem;
  padding: 0.4rem 0.65rem;
  border-radius: 0.375rem;
  scroll-margin: 0.5rem;
  cursor: pointer;
}
.option.active {
  background: var(--sc-hover);
}
.lead {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  color: var(--sc-faint);
}
.meta {
  flex: none;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  color: var(--sc-faint);
}
.option.quote {
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  padding-block: 0.55rem;
}
.option.quote .meta {
  flex: initial;
}
.said {
  font-family: var(--sc-read);
  font-size: 1.02rem;
  line-height: 1.5;
}
.people {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.people .title {
  grid-column: 1 / -1;
}
.option.speaker {
  justify-content: space-between;
}

@media (max-width: 47.99rem) {
  .palette {
    width: 100vw;
    height: 100dvh;
    margin: 0;
    border: 0;
    border-radius: 0;
  }
  .panel {
    height: 100%;
    max-height: none;
  }
  .list {
    flex: 1;
  }
  .option {
    min-height: 2.75rem;
  }
  .people {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
