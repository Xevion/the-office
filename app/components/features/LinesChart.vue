<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCount } from '@/lib/utils';
import type { CharacterEpisodeAppearance, EpisodeListItem } from '@/types';

const props = defineProps<{
  /** Every episode of the show, so ones without this character leave a visible gap. */
  episodes: EpisodeListItem[];
  appearances: CharacterEpisodeAppearance[];
  color: string | null;
}>();

interface Bar extends EpisodeListItem {
  lines: number;
}

const linesBySlug = computed(
  () => new Map(props.appearances.map(({ slug, appearances }) => [slug, appearances])),
);

const seasons = computed(() => {
  const groups = new Map<number, Bar[]>();
  for (const episode of props.episodes) {
    const bar = { ...episode, lines: linesBySlug.value.get(episode.slug) ?? 0 };
    const group = groups.get(episode.seasonNumber);
    if (group) group.push(bar);
    else groups.set(episode.seasonNumber, [bar]);
  }
  return [...groups].map(([number, bars]) => ({
    number,
    bars,
    total: bars.reduce((sum, bar) => sum + bar.lines, 0),
  }));
});

/** Every season shares one scale and one column width, so rows compare directly. */
const columns = computed(() => Math.max(...seasons.value.map(({ bars }) => bars.length)));
const peak = computed(() => Math.max(1, ...props.appearances.map((entry) => entry.appearances)));

const active = ref<string | null>(null);

/** Keeps the tooltip inside the chart near either edge. */
function align(index: number): string {
  if (index < columns.value * 0.25) return 'start';
  return index > columns.value * 0.7 ? 'end' : 'center';
}

const lineLabel = (count: number) => `${formatCount(count)} ${count === 1 ? 'line' : 'lines'}`;
</script>

<template>
  <div class="chart" :style="{ '--speaker': color ?? undefined, '--columns': columns }">
    <div v-for="season in seasons" :key="season.number" class="row">
      <span class="text-ink-muted"
        ><span class="season-word">Season </span>{{ season.number }}</span
      >
      <div class="bars">
        <NuxtLink
          v-for="(bar, index) in season.bars"
          :key="bar.slug"
          :to="`/episode/${bar.slug}`"
          :aria-label="`${bar.title}, season ${season.number} episode ${bar.episodeNumber}: ${lineLabel(bar.lines)}`"
          class="slot"
          @pointerenter="active = bar.slug"
          @pointerleave="active = null"
          @focus="active = bar.slug"
          @blur="active = null"
        >
          <span
            v-if="bar.lines > 0"
            class="bar speaker-bar"
            :style="{ height: `${(bar.lines / peak) * 100}%` }"
          />
          <span v-if="active === bar.slug" class="tip" :class="align(index)">
            <strong>{{ bar.lines === 0 ? 'No lines' : lineLabel(bar.lines) }}</strong>
            <span class="text-ink-muted">E{{ bar.episodeNumber }} {{ bar.title }}</span>
          </span>
        </NuxtLink>
      </div>
      <span class="total" :class="season.total > 0 ? 'text-ink' : 'text-ink-faint'">
        {{ formatCount(season.total) }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  display: grid;
  gap: 0.75rem;
  font-size: 0.875rem;
}
.row {
  display: grid;
  grid-template-columns: 4.75rem 1fr 3.25rem;
  align-items: end;
  gap: 0.75rem;
}
.total {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.bars {
  display: grid;
  grid-template-columns: repeat(var(--columns), 1fr);
  height: 2.75rem;
  border-bottom: 1px solid var(--sc-rule);
}
.slot {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0 1px;
}
.slot:hover,
.slot:focus-visible {
  background: var(--sc-hover);
  outline: none;
}
.slot:focus-visible {
  box-shadow: inset 0 0 0 2px var(--sc-link);
}
.bar {
  width: 100%;
  max-width: 1.5rem;
  min-height: 2px;
  border-radius: 4px 4px 0 0;
}
.tip {
  position: absolute;
  bottom: calc(100% + 0.4rem);
  z-index: 5;
  display: flex;
  flex-direction: column;
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.375rem;
  background: var(--sc-surface);
  color: var(--sc-ink);
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
  white-space: nowrap;
  pointer-events: none;
}
.tip.start {
  left: 0;
}
.tip.end {
  right: 0;
}
@media (max-width: 40rem) {
  .row {
    grid-template-columns: 1.75rem 1fr 2.5rem;
    gap: 0.4rem;
  }
  .season-word {
    display: none;
  }
  .slot {
    padding: 0 0.5px;
  }
  .bar {
    border-radius: 2px 2px 0 0;
  }
}
</style>
