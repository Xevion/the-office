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
      <h1 class="font-display text-ink text-3xl sm:text-4xl">The Office Quotes</h1>
      <p class="text-ink-muted mt-4 max-w-2xl">
        A searchable archive of dialogue from every episode of The Office (US). Browse by season or
        episode, look up a character's appearances, or use the search bar to find a quote.
      </p>
    </section>

    <section v-if="stats" class="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      <div class="border-rule bg-surface rounded-lg border p-4 text-center">
        <div class="text-link text-2xl font-semibold">{{ stats.seasons }}</div>
        <div class="text-ink-muted text-sm">Seasons</div>
      </div>
      <div class="border-rule bg-surface rounded-lg border p-4 text-center">
        <div class="text-link text-2xl font-semibold">{{ stats.episodes }}</div>
        <div class="text-ink-muted text-sm">Episodes</div>
      </div>
      <div class="border-rule bg-surface rounded-lg border p-4 text-center">
        <div class="text-link text-2xl font-semibold">{{ formatCount(stats.quotes) }}</div>
        <div class="text-ink-muted text-sm">Quotes</div>
      </div>
      <div class="border-rule bg-surface rounded-lg border p-4 text-center">
        <div class="text-link text-2xl font-semibold">{{ stats.characters }}</div>
        <div class="text-ink-muted text-sm">Characters</div>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <NuxtLink
        v-for="item in sections"
        :key="item.href"
        :to="item.href"
        class="border-rule bg-surface hover:border-link rounded-lg border p-5 transition-colors"
      >
        <h2 class="font-display text-ink text-lg">{{ item.name }}</h2>
        <p class="text-ink-muted mt-2 text-sm">{{ item.description }}</p>
      </NuxtLink>
    </section>
  </div>
</template>
