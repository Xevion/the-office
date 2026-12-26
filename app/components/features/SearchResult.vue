<script setup lang="ts">
import QuoteText from '@/components/features/QuoteText.vue';
import type { QuoteSearchResult } from '@/composables/useQuoteSearch';

defineProps<{ result: QuoteSearchResult; terms: string[] }>();
</script>

<template>
  <NuxtLink :to="result.href" class="hit-row">
    <span class="where">
      <span class="font-display text-ink">{{ result.episodeTitle }}</span>
      <span>S{{ result.seasonNumber }}E{{ result.episodeNumber }}</span>
      <span title="Estimated from where this line falls in the episode">
        {{ result.minutesIn < 1 ? 'near the start' : `~${result.minutesIn} min in` }}
      </span>
    </span>

    <span v-for="(line, index) in result.before" :key="`b-${index}`" class="line context">
      <span class="name speaker-ink" :style="{ '--speaker': line.color }">{{ line.speaker }}</span>
      <QuoteText :text="line.text" class="said" />
    </span>
    <span class="line">
      <span class="name speaker-ink" :style="{ '--speaker': result.color }">{{
        result.speaker
      }}</span>
      <QuoteText :text="result.text" :terms="terms" class="said" />
    </span>
    <span v-for="(line, index) in result.after" :key="`a-${index}`" class="line context">
      <span class="name speaker-ink" :style="{ '--speaker': line.color }">{{ line.speaker }}</span>
      <QuoteText :text="line.text" class="said" />
    </span>
  </NuxtLink>
</template>

<style scoped>
.hit-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.3rem;
  margin: 0 -0.75rem;
  padding: 1.1rem 0.75rem;
  border-radius: 0.5rem;
  transition: background-color 0.15s;
}
.hit-row:hover {
  background: var(--sc-surface);
}
.hit-row:focus-visible {
  outline: 2px solid var(--sc-link);
  outline-offset: -2px;
}
.where {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.75rem;
  margin-bottom: 0.15rem;
  font-size: 0.85rem;
  color: var(--sc-faint);
}
.where > :first-child {
  font-size: 1rem;
}
.hit-row:hover .where > :first-child {
  color: var(--sc-link);
}
.line {
  display: grid;
  grid-template-columns: 8.5rem minmax(0, 1fr);
  align-items: baseline;
  gap: 0 1.25rem;
}
.name {
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
  text-align: right;
}
.said {
  font-family: var(--sc-read);
  font-size: 1.05rem;
  line-height: 1.55;
  color: var(--sc-ink);
}
/* The neighbors only place the quote, so each keeps to one line. */
.context .name {
  font-weight: 400;
}
.context .said {
  overflow: hidden;
  font-size: 0.95rem;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--sc-faint);
}
@media (min-width: 34.01rem) {
  .where {
    padding-left: 9.75rem;
  }
}
@media (max-width: 34rem) {
  .line {
    grid-template-columns: minmax(0, 1fr);
  }
  .name {
    text-align: left;
  }
  .context {
    display: flex;
    gap: 0.5rem;
  }
  .context .name {
    flex: none;
  }
  .context .said {
    min-width: 0;
  }
}
</style>
