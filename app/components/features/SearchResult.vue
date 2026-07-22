<script setup lang="ts">
import { computed } from 'vue';
import { encodeSearchTerms } from '@/composables/useQuoteSearch';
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
  const wanted = new Set(props.terms);
  if (wanted.size === 0) return [{ text: props.result.text, matched: false }];

  return props.result.text
    .split(WORD_BOUNDARY)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: encodeSearchTerms(part).some((token) => wanted.has(token)),
    }));
});
</script>

<template>
  <NuxtLink
    :to="result.href"
    class="block rounded-lg border border-gray-200 bg-white p-4 transition-colors hover:border-blue-300 hover:shadow-sm"
  >
    <p class="text-gray-800">
      <template v-for="(segment, index) in segments" :key="index">
        <mark v-if="segment.matched" class="rounded-sm bg-amber-200 px-0.5 text-inherit">{{
          segment.text
        }}</mark>
        <template v-else>{{ segment.text }}</template>
      </template>
    </p>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
      <span class="font-medium text-gray-700">{{ result.speaker }}</span>
      <span class="text-xs text-gray-400">
        S{{ result.seasonNumber }}E{{ result.episodeNumber }} {{ result.episodeTitle }}
      </span>
    </div>
  </NuxtLink>
</template>
