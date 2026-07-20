<script setup lang="ts">
import { computed } from 'vue';
import type { QuoteSearchResult } from '@/composables/useQuoteSearch';

const props = defineProps<{
  result: QuoteSearchResult;
  query: string;
}>();

interface TextSegment {
  text: string;
  matched: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const segments = computed<TextSegment[]>(() => {
  const terms = [...new Set(props.query.trim().split(/\s+/).filter(Boolean))];
  if (terms.length === 0) return [{ text: props.result.text, matched: false }];

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  return props.result.text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: terms.some((term) => term.toLowerCase() === part.toLowerCase()),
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
