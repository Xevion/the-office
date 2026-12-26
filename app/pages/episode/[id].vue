<script setup lang="ts">
import { computed, ref } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import CharacterBadges from '@/components/features/CharacterBadges.vue';
import ScriptView from '@/components/features/ScriptView.vue';
import ScriptMinimap from '@/components/features/ScriptMinimap.vue';
import { episodeImage } from '@/lib/utils';
import type { EpisodeDetail } from '@/types';

const route = useRoute();

const { data } = await useFetch<EpisodeDetail>(() => `/api/episodes/${route.params.id}`, {
  key: () => `episode:${route.params.id}`,
});

if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Episode not found' });

const episode = computed(() => data.value?.episode ?? null);
const scriptWrap = ref<HTMLElement | null>(null);

const breadcrumbs = computed(() => {
  const current = episode.value;
  if (!current) return [{ text: 'Home', to: '/' }];
  return [
    { text: 'Home', to: '/' },
    { text: `Season ${current.seasonNumber}`, to: `/season/${current.seasonNumber}` },
    { text: current.title },
  ];
});

const hasCharacters = computed(() => Object.keys(episode.value?.characters ?? {}).length > 0);

/** Width the speaker column needs for most lines, ignoring outlier multi-speaker annotations. */
const speakerWidth = computed(() => {
  const current = episode.value;
  if (!current) return null;
  const lengths: number[] = [];
  for (const scene of current.scenes) {
    for (const quote of scene.quotes) {
      const name = quote.isAnnotated
        ? quote.speaker.replace(/{([^}]+)}/g, (_, slug: string) => quote.characters[slug] ?? slug)
        : quote.speaker;
      lengths.push(name.length);
    }
  }
  if (lengths.length === 0) return null;
  lengths.sort((a, b) => a - b);
  const percentile = lengths[Math.floor(lengths.length * 0.85)] ?? lengths[lengths.length - 1]!;
  return `${Math.min(Math.max(percentile + 1, 6), 14)}ch`;
});

useSeoMeta({
  title: () => (episode.value ? `${episode.value.title} | The Office Quotes` : 'The Office Quotes'),
  description: () => episode.value?.description ?? '',
  ogTitle: () => episode.value?.title ?? '',
  ogDescription: () => episode.value?.description ?? '',
  ogImage: () =>
    episode.value ? episodeImage(episode.value.seasonNumber, episode.value.episodeNumber) : '',
});
</script>

<template>
  <div v-if="data && episode" class="w-full pb-16">
    <Breadcrumb :items="breadcrumbs" />

    <div class="mx-auto max-w-4xl px-4 py-6">
      <header class="ep-head">
        <img
          :src="episodeImage(episode.seasonNumber, episode.episodeNumber)"
          :alt="episode.title"
          loading="lazy"
          class="ep-still"
        />
        <div class="min-w-0">
          <p class="ep-eyebrow">
            Season {{ episode.seasonNumber }} &middot; Episode {{ episode.episodeNumber }}
          </p>
          <h1 class="ep-title">{{ episode.title }}</h1>
          <p v-if="episode.description" class="ep-desc">{{ episode.description }}</p>
          <CharacterBadges v-if="hasCharacters" :characters="episode.characters" class="mt-4" />
        </div>
      </header>

      <div ref="scriptWrap" class="mt-8">
        <ScriptView
          :scenes="episode.scenes"
          :speaker-index="data.speakerIndex"
          :colors="data.colors"
          :speaker-width="speakerWidth"
        />
      </div>

      <nav class="ep-nav">
        <NuxtLink v-if="data.previous" :to="`/episode/${data.previous.slug}`" class="ep-navlink">
          <span class="ep-navlabel"
            >&larr; S{{ data.previous.seasonNumber }}E{{ data.previous.episodeNumber }}</span
          >
          <span class="ep-navtitle">{{ data.previous.title }}</span>
        </NuxtLink>
        <span v-else />

        <NuxtLink
          v-if="data.next"
          :to="`/episode/${data.next.slug}`"
          class="ep-navlink ep-navlink-next"
        >
          <span class="ep-navlabel"
            >S{{ data.next.seasonNumber }}E{{ data.next.episodeNumber }} &rarr;</span
          >
          <span class="ep-navtitle">{{ data.next.title }}</span>
        </NuxtLink>
      </nav>
    </div>

    <ScriptMinimap :container="scriptWrap" />
  </div>
</template>

<style scoped>
.ep-head {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
@media (min-width: 40rem) {
  .ep-head {
    flex-direction: row;
    align-items: flex-start;
    gap: 1.5rem;
  }
}
.ep-still {
  width: 100%;
  border-radius: 0.5rem;
  border: 1px solid var(--sc-rule);
  object-fit: cover;
}
@media (min-width: 40rem) {
  .ep-still {
    width: 17rem;
    flex-shrink: 0;
  }
}
.ep-eyebrow {
  font-family: var(--sc-type);
  font-size: 0.72rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--sc-gold);
  margin: 0;
}
.ep-title {
  font-family: var(--sc-type);
  font-weight: 700;
  letter-spacing: 0.01em;
  font-size: clamp(1.7rem, 4vw, 2.35rem);
  line-height: 1.08;
  text-wrap: balance;
  color: var(--sc-ink);
  margin: 0.35rem 0 0;
}
.ep-desc {
  font-family: var(--sc-read);
  font-size: 1.02rem;
  line-height: 1.6;
  color: var(--sc-muted);
  margin: 0.75rem 0 0;
}

.ep-nav {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 2.5rem;
}
@media (min-width: 40rem) {
  .ep-nav {
    flex-direction: row;
    justify-content: space-between;
  }
}
.ep-navlink {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.5rem;
  padding: 0.7rem 1rem;
  transition: border-color 0.15s;
}
.ep-navlink:hover {
  border-color: color-mix(in oklch, var(--sc-muted) 45%, var(--sc-rule));
}
.ep-navlink-next {
  text-align: right;
}
.ep-navlabel {
  font-family: var(--sc-type);
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  color: var(--sc-faint);
}
.ep-navtitle {
  font-family: var(--sc-read);
  color: var(--sc-ink);
}
</style>
