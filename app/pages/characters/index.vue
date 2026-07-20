<script setup lang="ts">
import { computed, ref } from 'vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import type { CharacterListEntry } from '@/types';
import { characterPortrait, formatCount } from '@/lib/utils';

const { data } = await useFetch<CharacterListEntry[]>('/api/characters', {
  key: 'characters',
});

const query = ref('');

const characters = computed(() => {
  const list = data.value ?? [];
  const term = query.value.trim().toLowerCase();
  if (!term) return list;
  return list.filter((character) => character.name.toLowerCase().includes(term));
});

useSeoMeta({
  title: 'Characters - The Office',
  description: 'Browse every character from The Office, sorted by number of lines spoken.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="[{ text: 'Home', to: '/' }, { text: 'Characters' }]" />
    <div class="mx-auto max-w-6xl px-4 py-6">
      <h1 class="font-display text-3xl text-gray-900">Characters</h1>
      <input
        v-model="query"
        type="text"
        placeholder="Filter by name..."
        class="mt-4 w-full max-w-sm rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-blue-600 focus:ring-1 focus:ring-blue-600 focus:outline-none"
      />
      <p class="mt-2 text-sm text-gray-500">
        {{ characters.length }} {{ characters.length === 1 ? 'character' : 'characters' }}
      </p>

      <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        <NuxtLink
          v-for="character in characters"
          :key="character.slug"
          :to="`/characters/${character.slug}`"
          class="flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-shadow hover:shadow-md"
        >
          <div class="aspect-square w-full bg-gray-100">
            <img
              v-if="character.hasPortrait"
              :src="characterPortrait(character.slug)"
              :alt="character.name"
              class="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div class="flex flex-1 flex-col gap-0.5 p-3">
            <span class="font-semibold text-gray-900">{{ character.name }}</span>
            <span v-if="character.actor" class="text-sm text-gray-500">{{ character.actor }}</span>
            <span class="mt-auto text-xs text-gray-400 tabular-nums">
              {{ formatCount(character.appearances) }}
              {{ character.appearances === 1 ? 'line' : 'lines' }}
            </span>
          </div>
        </NuxtLink>
      </div>

      <p v-if="characters.length === 0" class="mt-8 text-center text-sm text-gray-500">
        No characters match "{{ query }}".
      </p>
    </div>
  </div>
</template>
