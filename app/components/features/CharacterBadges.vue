<script setup lang="ts">
import type { CharacterAppearances } from '@/types';

defineProps<{
  characters: CharacterAppearances;
}>();
</script>

<template>
  <div class="flex flex-wrap gap-2 pt-2">
    <NuxtLink
      v-for="(character, slug) in characters"
      :key="slug"
      :to="`/characters/${slug}`"
      :title="`${character.appearances} ${character.appearances === 1 ? 'line' : 'lines'}`"
      class="inline-flex items-center gap-1.5 rounded-md bg-gray-100 px-2.5 py-1 text-sm text-gray-800 transition-colors hover:bg-gray-200"
    >
      {{ character.name }}
      <span class="rounded bg-gray-300/70 px-1.5 py-0.5 text-xs tabular-nums">
        {{ character.appearances }}
      </span>
    </NuxtLink>
  </div>
</template>
