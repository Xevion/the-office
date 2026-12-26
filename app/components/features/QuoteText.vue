<script setup lang="ts">
import { computed } from 'vue';
import { buildSnippet } from '@/lib/snippet';
import type { QueryWord } from '@/lib/searchMatch';

const props = withDefaults(
  defineProps<{
    text: string;
    /** Searched words to highlight. */
    words?: QueryWord[];
    /** Cuts longer text down to an excerpt around the first match. */
    maxChars?: number;
  }>(),
  { words: () => [], maxChars: Infinity },
);

interface Piece {
  text: string;
  matched: boolean;
  /** Inside a `[stage direction]`. */
  act: boolean;
}

const snippet = computed(() => buildSnippet(props.text, props.words, props.maxChars));

const pieces = computed<Piece[]>(() => {
  let act = false;
  return snippet.value.segments.flatMap(({ text, matched }) =>
    text
      .split(/([[\]])/)
      .filter(Boolean)
      .map((part) => {
        if (part === '[') act = true;
        const piece = { text: part, matched, act };
        if (part === ']') act = false;
        return piece;
      }),
  );
});
</script>

<template>
  <span
    ><template v-if="snippet.leadingEllipsis">&hellip;</template
    ><template v-for="(piece, index) in pieces" :key="index"
      ><mark v-if="piece.matched" class="hit" :class="{ act: piece.act }">{{ piece.text }}</mark
      ><em v-else-if="piece.act" class="act">{{ piece.text }}</em
      ><template v-else>{{ piece.text }}</template></template
    ><template v-if="snippet.trailingEllipsis">&hellip;</template></span
  >
</template>

<style scoped>
.hit {
  border-radius: 0.15em;
  background: var(--sc-mark);
  color: inherit;
}
.act {
  font-style: italic;
}
em.act {
  color: var(--sc-muted);
}
</style>
