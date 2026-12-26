<script setup lang="ts">
import { computed } from 'vue';
import { formatCount } from '@/lib/utils';
import type { SiteStats } from '@/types';

const { data: stats } = await useFetch<SiteStats>('/api/stats', { key: 'stats' });

const totals = computed(() => {
  if (!stats.value) return [];
  const { seasons, episodes, quotes, characters } = stats.value;
  return [
    { name: 'Seasons', count: seasons },
    { name: 'Episodes', count: episodes },
    { name: 'Quotes', count: quotes },
    { name: 'Characters', count: characters },
  ];
});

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
      <h1 class="page-title">The Office Quotes</h1>
      <p class="prose-read mt-4 max-w-2xl">
        A searchable archive of dialogue from every episode of The Office (US). Browse by season or
        episode, look up a character's appearances, or use the search bar to find a quote.
      </p>
    </section>

    <dl
      v-if="stats"
      class="border-rule mb-10 grid grid-cols-2 gap-y-6 border-y py-6 sm:grid-cols-4"
    >
      <div v-for="total in totals" :key="total.name" class="flex flex-col-reverse">
        <dt class="text-ink-muted text-sm">{{ total.name }}</dt>
        <dd class="font-display text-ink text-3xl">{{ formatCount(total.count) }}</dd>
      </div>
    </dl>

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
