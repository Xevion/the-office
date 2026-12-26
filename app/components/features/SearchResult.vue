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
    class="border-rule bg-surface hover:border-link block rounded-lg border p-4 transition-colors hover:shadow-sm"
  >
    <p v-if="result.before.length > 0" class="space-y-0.5">
      <span
        v-for="(line, index) in result.before"
        :key="index"
        class="text-ink-faint block text-sm"
      >
        {{ line.speaker }}: {{ line.text }}
      </span>
    </p>
    <p class="text-ink" :class="{ 'mt-1': result.before.length > 0 }">
      <span class="text-ink font-medium">{{ result.speaker }}: </span>
      <template v-for="(segment, index) in segments" :key="index">
        <mark v-if="segment.matched" class="bg-mark rounded-sm px-0.5 text-inherit">{{
          segment.text
        }}</mark>
        <template v-else>{{ segment.text }}</template>
      </template>
    </p>
    <p v-if="result.after.length > 0" class="mt-1 space-y-0.5">
      <span v-for="(line, index) in result.after" :key="index" class="text-ink-faint block text-sm">
        {{ line.speaker }}: {{ line.text }}
      </span>
    </p>
    <div class="text-ink-faint mt-2 flex items-center justify-between gap-3 text-xs">
      <span class="min-w-0 truncate">
        S{{ result.seasonNumber }}E{{ result.episodeNumber }} {{ result.episodeTitle }}
      </span>
      <QuotePosition :minutes="result.minutesIn" class="shrink-0" />
    </div>
  </NuxtLink>
</template>
