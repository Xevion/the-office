<script setup lang="ts">
import { computed } from 'vue';
import QuoteText from '@/components/features/QuoteText.vue';
import type { Passage } from '@/composables/useQuoteSearch';
import type { QueryWord } from '@/lib/searchMatch';

/** Passages from one episode, in order. */
const props = defineProps<{ passages: Passage[]; words: QueryWord[] }>();

const episode = computed(() => props.passages[0]!);

function timeOf({ minutesIn }: Passage): string {
  return minutesIn < 1 ? 'near the start' : `~${minutesIn} min in`;
}

const blocks = computed(() =>
  props.passages.map((passage, index) => {
    const previous = props.passages[index - 1];
    return {
      ...passage,
      time: previous && timeOf(previous) !== timeOf(passage) ? timeOf(passage) : null,
      lines: passage.lines.map((line, i) => ({
        ...line,
        named: line.speaker !== passage.lines[i - 1]?.speaker,
      })),
    };
  }),
);
</script>

<template>
  <section class="episode">
    <h2 class="where">
      <NuxtLink :to="`/episode/${episode.episodeSlug}`" class="title">{{
        episode.episodeTitle
      }}</NuxtLink>
      <span>S{{ episode.seasonNumber }}E{{ episode.episodeNumber }}</span>
      <span title="Estimated from where this line falls in the episode">{{ timeOf(episode) }}</span>
    </h2>

    <div v-for="block in blocks" :key="block.id" class="passage">
      <p v-if="block.time" class="where">{{ block.time }}</p>
      <NuxtLink
        v-for="line in block.lines"
        :key="line.id"
        :to="line.href"
        class="line"
        :class="{ context: !line.hit }"
        :tabindex="line.hit ? undefined : -1"
      >
        <span
          class="name speaker-ink"
          :class="{ 'sr-only': !line.named }"
          :style="{ '--speaker': line.color }"
          >{{ line.speaker }}</span
        >
        <QuoteText :text="line.text" :words="line.hit ? words : undefined" class="said" />
      </NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.episode {
  padding: 1.25rem 0;
}
.where {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.75rem;
  margin-bottom: 0.25rem;
  font-size: 0.85rem;
  color: var(--sc-faint);
}
.title {
  font-family: var(--sc-type);
  font-size: 1.05rem;
  color: var(--sc-ink);
}
.title:hover {
  color: var(--sc-link);
}
.passage + .passage {
  margin-top: 1.25rem;
}
.line {
  display: grid;
  grid-template-columns: 8rem minmax(0, 1fr);
  align-items: baseline;
  gap: 0 1.25rem;
  margin: 0 -0.75rem;
  padding: 0.15rem 0.75rem;
  border-radius: 0.375rem;
}
.line:hover {
  background: var(--sc-hover);
}
.line:focus-visible,
.title:focus-visible {
  outline: 2px solid var(--sc-link);
  outline-offset: -1px;
}
.name {
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
  text-align: right;
}
.said {
  grid-column: 2;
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
  color: var(--sc-muted);
}
@media (min-width: 34.01rem) {
  .where {
    padding-left: 9.25rem;
  }
}
@media (max-width: 34rem) {
  .line {
    display: block;
  }
  .line:not(.context) .name {
    margin-right: 0.5rem;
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
