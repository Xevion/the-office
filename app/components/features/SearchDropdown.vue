<script setup lang="ts">
import { computed } from 'vue';
import { FilmIcon, Loader2Icon, MessageSquareIcon, UserIcon } from 'lucide-vue-next';
import { buildSnippet } from '@/lib/snippet';
import QuotePosition from '@/components/features/QuotePosition.vue';
import type { EntityResult, QuoteSearchResult } from '@/composables/useQuoteSearch';

const props = defineProps<{
  idPrefix: string;
  pending: boolean;
  characters: EntityResult[];
  episodes: EntityResult[];
  quotes: QuoteSearchResult[];
  terms: string[];
  activeIndex: number;
  query: string;
}>();

const emit = defineEmits<{
  (event: 'select', href: string): void;
  (event: 'set-active', index: number): void;
}>();

const episodeOffset = computed(() => props.characters.length);
const quoteOffset = computed(() => props.characters.length + props.episodes.length);

const hasResults = computed(
  () => props.characters.length + props.episodes.length + props.quotes.length > 0,
);
const showQuoteHeader = computed(
  () => props.quotes.length > 0 && (props.characters.length > 0 || props.episodes.length > 0),
);

const entities = computed(() => [
  ...props.characters.map((entity, i) => ({ entity, index: i })),
  ...props.episodes.map((entity, i) => ({ entity, index: episodeOffset.value + i })),
]);

const quoteRows = computed(() =>
  props.quotes.map((quote, i) => ({
    quote,
    index: quoteOffset.value + i,
    snippet: buildSnippet(quote.text, props.terms),
  })),
);

function rowClass(index: number): string {
  return index === props.activeIndex ? 'bg-blue-50' : 'hover:bg-gray-50';
}

function onSelect(event: MouseEvent, href: string) {
  event.preventDefault();
  emit('select', href);
}
</script>

<template>
  <li v-if="pending" class="flex items-center gap-2 px-4 py-3 text-sm text-gray-500">
    <Loader2Icon class="size-4 animate-spin" />
    Searching...
  </li>

  <template v-else-if="hasResults">
    <template v-if="entities.length > 0">
      <li
        v-if="characters.length > 0"
        role="presentation"
        class="px-4 pt-2 pb-1 text-xs font-medium tracking-wide text-gray-400 uppercase"
      >
        Characters
      </li>
      <li
        v-for="{ entity, index } in entities.filter((e) => e.entity.kind === 'character')"
        :id="`${idPrefix}-${index}`"
        :key="`c-${entity.href}`"
        role="option"
        :aria-selected="index === activeIndex"
        class="flex cursor-pointer items-center gap-3 px-4 py-2"
        :class="rowClass(index)"
        @mousedown="onSelect($event, entity.href)"
        @mouseenter="emit('set-active', index)"
      >
        <UserIcon class="size-4 shrink-0 text-gray-400" />
        <span class="truncate text-sm text-gray-800">{{ entity.title }}</span>
        <span class="ml-auto shrink-0 text-xs text-gray-400 tabular-nums">{{ entity.meta }}</span>
      </li>

      <li
        v-if="episodes.length > 0"
        role="presentation"
        class="px-4 pt-2 pb-1 text-xs font-medium tracking-wide text-gray-400 uppercase"
      >
        Episodes
      </li>
      <li
        v-for="{ entity, index } in entities.filter((e) => e.entity.kind === 'episode')"
        :id="`${idPrefix}-${index}`"
        :key="`e-${entity.href}`"
        role="option"
        :aria-selected="index === activeIndex"
        class="flex cursor-pointer items-center gap-3 px-4 py-2"
        :class="rowClass(index)"
        @mousedown="onSelect($event, entity.href)"
        @mouseenter="emit('set-active', index)"
      >
        <FilmIcon class="size-4 shrink-0 text-gray-400" />
        <span class="truncate text-sm text-gray-800">{{ entity.title }}</span>
        <span class="ml-auto shrink-0 text-xs text-gray-400 tabular-nums">{{ entity.meta }}</span>
      </li>
    </template>

    <li
      v-if="showQuoteHeader"
      role="presentation"
      class="flex items-center gap-1.5 px-4 pt-2 pb-1 text-xs font-medium tracking-wide text-gray-400 uppercase"
    >
      <MessageSquareIcon class="size-3" />
      Quotes
    </li>
    <li
      v-for="row in quoteRows"
      :id="`${idPrefix}-${row.index}`"
      :key="row.quote.id"
      role="option"
      :aria-selected="row.index === activeIndex"
      class="flex cursor-pointer flex-col gap-0.5 px-4 py-2"
      :class="rowClass(row.index)"
      @mousedown="onSelect($event, row.quote.href)"
      @mouseenter="emit('set-active', row.index)"
    >
      <p class="line-clamp-2 text-sm text-gray-800">
        <span v-if="row.snippet.leadingEllipsis">…</span>
        <template v-for="(segment, index) in row.snippet.segments" :key="index">
          <mark v-if="segment.matched" class="rounded-sm bg-amber-200 text-inherit">{{
            segment.text
          }}</mark>
          <template v-else>{{ segment.text }}</template>
        </template>
        <span v-if="row.snippet.trailingEllipsis">…</span>
      </p>
      <div class="flex items-center justify-between gap-2 text-xs text-gray-500">
        <span class="min-w-0 truncate">
          {{ row.quote.speaker }} · S{{ row.quote.seasonNumber }}E{{ row.quote.episodeNumber }}
          {{ row.quote.episodeTitle }}
        </span>
        <QuotePosition :minutes="row.quote.minutesIn" class="shrink-0" />
      </div>
    </li>
  </template>

  <li v-else-if="query.trim() !== ''" class="px-4 py-3 text-sm text-gray-500">
    No results for "{{ query }}".
  </li>
</template>
