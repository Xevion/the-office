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
      class="bg-sunken text-ink hover:bg-hover inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm transition-colors"
    >
      {{ character.name }}
      <span class="bg-rule rounded px-1.5 py-0.5 text-xs tabular-nums">
        {{ character.appearances }}
      </span>
    </NuxtLink>
  </div>
</template>
