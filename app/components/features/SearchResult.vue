<script setup lang="ts">
import { computed } from 'vue';
import { encodeSearchTerms } from '@/composables/useQuoteSearch';
import QuotePosition from '@/components/features/QuotePosition.vue';
import type { QuoteSearchResult } from '@/composables/useQuoteSearch';

const props = defineProps<{
  result: QuoteSearchResult;
  terms: string[];
}>();

interface TextSegment {
  text: string;
  matched: boolean;
}

const WORD_BOUNDARY = /([^\p{L}\p{N}']+)/u;

const segments = computed<TextSegment[]>(() => {
  if (props.terms.length === 0) return [{ text: props.result.text, matched: false }];

  /** Prefix-aware to mirror the forward index: a query term matches any word it prefixes. */
  const matches = (token: string) =>
    props.terms.some((term) => token.startsWith(term) || term.startsWith(token));

  return props.result.text
    .split(WORD_BOUNDARY)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: encodeSearchTerms(part).some(matches),
    }));
});
</script>

<template>
  <NuxtLink
    :to="result.href"
    class="border-rule bg-surface hover:border-link block rounded-lg border p-4 transition-colors"
  >
    <div class="font-read grid gap-x-5 gap-y-1 sm:grid-cols-[8.5rem_1fr]">
      <template v-for="(line, index) in result.before" :key="`b-${index}`">
        <span class="text-ink-faint font-sans text-sm sm:text-right">{{ line.speaker }}</span>
        <span class="text-ink-faint text-sm">{{ line.text }}</span>
      </template>

      <span class="text-ink font-sans font-semibold sm:text-right">{{ result.speaker }}</span>
      <span class="text-ink">
        <template v-for="(segment, index) in segments" :key="index">
          <mark v-if="segment.matched" class="bg-mark rounded-sm px-0.5 text-inherit">{{
            segment.text
          }}</mark>
          <template v-else>{{ segment.text }}</template>
        </template>
      </span>

      <template v-for="(line, index) in result.after" :key="`a-${index}`">
        <span class="text-ink-faint font-sans text-sm sm:text-right">{{ line.speaker }}</span>
        <span class="text-ink-faint text-sm">{{ line.text }}</span>
      </template>
    </div>
    <div class="text-ink-faint mt-3 flex items-center justify-between gap-3 text-sm">
      <span class="min-w-0 truncate">
        S{{ result.seasonNumber }}E{{ result.episodeNumber }} {{ result.episodeTitle }}
      </span>
      <QuotePosition :minutes="result.minutesIn" class="shrink-0" />
    </div>
  </NuxtLink>
</template>
