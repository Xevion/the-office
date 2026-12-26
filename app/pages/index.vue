<script setup lang="ts">
import { computed, ref } from 'vue';
import { SearchIcon } from '@lucide/vue';
import AppImage from '@/components/common/AppImage.vue';
import CharacterPortrait from '@/components/features/CharacterPortrait.vue';
import ExchangeCard from '@/components/features/ExchangeCard.vue';
import { formatCount } from '@/lib/utils';
import type { HomeData } from '@/types';

const { data } = await useFetch<HomeData>('/api/home', { key: 'home' });
const home = computed(() => data.value!);

const query = ref('');
const router = useRouter();

function onSearch() {
  const q = query.value.trim();
  void router.push({ path: '/search', query: q ? { q } : {} });
}

usePageMeta({
  title: 'The Office Quotes',
  description:
    'Search and read the dialogue of every episode of The Office (US), by episode, character or quote.',
});
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-10">
    <section>
      <h1 class="page-title">The Office Quotes</h1>
      <p class="prose-read mt-3">
        {{ formatCount(home.stats.quotes) }} lines from all {{ home.stats.episodes }} episodes,
        searchable and readable as scripts.
      </p>
      <form class="mt-6 flex gap-2" role="search" action="/search" @submit.prevent="onSearch">
        <div class="relative flex-1">
          <SearchIcon
            class="text-ink-muted pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
          />
          <input
            v-model="query"
            type="text"
            enterkeyhint="search"
            autocomplete="off"
            name="q"
            aria-label="Search quotes"
            placeholder="Bears, beets..."
            class="border-rule bg-surface text-ink placeholder:text-ink-faint focus:border-link focus:ring-link w-full rounded-lg border py-3.5 pr-4 pl-12 text-lg focus:ring-1 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          class="bg-link text-page cursor-pointer rounded-lg px-5 font-semibold transition-opacity hover:opacity-90"
        >
          Search
        </button>
      </form>
    </section>

    <ExchangeCard :exchanges="home.exchanges" :colors="home.colors" class="mt-8" />

    <section class="mt-12">
      <div class="flex items-baseline justify-between gap-4">
        <h2 class="font-display text-ink text-2xl">Characters</h2>
        <NuxtLink to="/characters" class="text-link text-sm hover:underline">
          All {{ home.stats.characters }}
        </NuxtLink>
      </div>
      <ul class="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6">
        <li v-for="character in home.cast" :key="character.slug">
          <NuxtLink :to="`/characters/${character.slug}`" class="group block">
            <CharacterPortrait
              :portrait="character.portrait"
              :name="character.name"
              class="rounded-lg"
            />
            <span class="text-ink group-hover:text-link mt-2 block text-sm font-semibold">
              {{ character.name }}
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section class="mt-12">
      <div class="flex items-baseline justify-between gap-4">
        <h2 class="font-display text-ink text-2xl">Seasons</h2>
        <NuxtLink to="/episodes" class="text-link text-sm hover:underline">All episodes</NuxtLink>
      </div>
      <ul class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <li v-for="season in home.seasons" :key="season.seasonNumber">
          <NuxtLink :to="`/season/${season.seasonNumber}`" class="group block">
            <AppImage
              :image="season.still"
              alt=""
              sizes="xs:50vw sm:280px"
              class="aspect-video rounded-lg"
            />
            <span class="mt-2 flex items-baseline justify-between gap-2">
              <span class="font-display text-ink group-hover:text-link text-lg">
                Season {{ season.seasonNumber }}
              </span>
              <span class="text-ink-muted text-sm">{{ season.episodeCount }} episodes</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>
  </div>
</template>
