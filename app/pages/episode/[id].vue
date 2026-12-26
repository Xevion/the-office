<script setup lang="ts">
import { computed, ref } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import CharacterBadges from '@/components/features/CharacterBadges.vue';
import ScriptView from '@/components/features/ScriptView.vue';
import ScriptMinimap from '@/components/features/ScriptMinimap.vue';
import AppImage from '@/components/common/AppImage.vue';
import type { EpisodeDetail } from '@/types';

const route = useRoute();

const { data } = await useFetch<EpisodeDetail>(() => `/api/episodes/${route.params.id}`, {
  key: () => `episode:${route.params.id}`,
});

if (!data.value)
  throw createError({ statusCode: 404, statusMessage: 'Episode not found', fatal: true });

const episode = computed(() => data.value?.episode ?? null);
const scriptWrap = ref<HTMLElement | null>(null);

const breadcrumbs = computed(() => {
  const current = episode.value;
  if (!current) return [{ text: 'Home', to: '/' }];
  return [
    { text: 'Home', to: '/' },
    { text: 'Episodes', to: '/episodes' },
    { text: `Season ${current.seasonNumber}`, to: `/season/${current.seasonNumber}` },
    { text: current.title },
  ];
});

const airDate = computed(() => {
  const date = episode.value?.airDate;
  if (!date) return null;
  // A bare date parses as UTC midnight, so it must be formatted in UTC too.
  return new Date(date).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
});

const listFormat = new Intl.ListFormat('en-US');
const credits = computed(() => {
  const current = episode.value;
  if (!current) return [];
  return [
    { label: 'Directed by', names: current.directedBy },
    { label: 'Written by', names: current.writtenBy },
  ].flatMap(({ label, names }) =>
    names.length > 0 ? [{ label, text: listFormat.format(names) }] : [],
  );
});

const hasCharacters = computed(() => Object.keys(episode.value?.characters ?? {}).length > 0);

/** Width the speaker column needs for most lines, ignoring outlier multi-speaker annotations. */
const speakerWidth = computed(() => {
  const current = episode.value;
  if (!current) return null;
  const lengths: number[] = [];
  for (const scene of current.scenes) {
    for (const quote of scene.entries) {
      if ('direction' in quote) continue;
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

usePageMeta({
  title: () => episode.value?.title ?? 'Episode',
  description: () => episode.value?.description ?? '',
  image: episode.value ? { ref: episode.value.still, shape: 'wide' } : undefined,
});
</script>

<template>
  <div v-if="data && episode" class="w-full pb-16">
    <Breadcrumb :items="breadcrumbs" />

    <div class="mx-auto max-w-4xl px-4 py-6">
      <header class="ep-head">
        <AppImage
          :image="episode.still"
          :alt="episode.title"
          sizes="xs:100vw sm:320px"
          priority
          class="ep-still"
        />
        <div class="min-w-0">
          <p class="eyebrow">
            Season {{ episode.seasonNumber }} &middot; Episode {{ episode.episodeNumber }}
            <template v-if="airDate">&middot; {{ airDate }}</template>
          </p>
          <h1 class="page-title mt-1">{{ episode.title }}</h1>
          <p v-if="episode.description" class="prose-read mt-3">{{ episode.description }}</p>
          <dl v-if="credits.length" class="text-ink-muted mt-3 text-sm">
            <div v-for="credit in credits" :key="credit.label">
              <dt class="text-ink-faint inline">{{ credit.label }}</dt>
              {{ ' ' }}
              <dd class="inline">{{ credit.text }}</dd>
            </div>
          </dl>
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
  aspect-ratio: 16 / 9;
}
@media (min-width: 40rem) {
  .ep-still {
    width: 20rem;
    flex-shrink: 0;
  }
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
  font-size: 0.8rem;
  color: var(--sc-faint);
}
.ep-navtitle {
  font-family: var(--sc-read);
  color: var(--sc-ink);
}
</style>
