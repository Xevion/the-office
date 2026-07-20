<script setup lang="ts">
import { formatCount } from '@/lib/utils';
import type { SiteStats } from '@/types';

const { data: stats } = await useFetch<SiteStats>('/api/stats', { key: 'stats' });

const sections = [
  {
    name: 'Seasons',
    href: '/seasons',
    description: 'Browse all nine seasons and jump into any episode.',
  },
  {
    name: 'Episodes',
    href: '/episodes',
    description: 'The full list of every episode, grouped by season.',
  },
  {
    name: 'Characters',
    href: '/characters',
    description: 'Look up a character to see where they show up across the show.',
  },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-6">
    <section class="mb-10">
      <h1 class="font-display text-3xl text-gray-900 sm:text-4xl">The Office Quotes</h1>
      <p class="mt-4 max-w-2xl text-gray-600">
        A searchable archive of dialogue from every episode of The Office (US). Browse by season or
        episode, look up a character's appearances, or use the search bar to find a quote.
      </p>
    </section>

    <section v-if="stats" class="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      <div class="rounded-lg border border-gray-200 bg-white p-4 text-center">
        <div class="text-2xl font-semibold text-blue-600">{{ stats.seasons }}</div>
        <div class="text-sm text-gray-500">Seasons</div>
      </div>
      <div class="rounded-lg border border-gray-200 bg-white p-4 text-center">
        <div class="text-2xl font-semibold text-blue-600">{{ stats.episodes }}</div>
        <div class="text-sm text-gray-500">Episodes</div>
      </div>
      <div class="rounded-lg border border-gray-200 bg-white p-4 text-center">
        <div class="text-2xl font-semibold text-blue-600">{{ formatCount(stats.quotes) }}</div>
        <div class="text-sm text-gray-500">Quotes</div>
      </div>
      <div class="rounded-lg border border-gray-200 bg-white p-4 text-center">
        <div class="text-2xl font-semibold text-blue-600">{{ stats.characters }}</div>
        <div class="text-sm text-gray-500">Characters</div>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <NuxtLink
        v-for="item in sections"
        :key="item.href"
        :to="item.href"
        class="rounded-lg border border-gray-200 bg-white p-5 transition-colors hover:border-blue-600"
      >
        <h2 class="font-display text-lg text-gray-900">{{ item.name }}</h2>
        <p class="mt-2 text-sm text-gray-600">{{ item.description }}</p>
      </NuxtLink>
    </section>
  </div>
</template>
