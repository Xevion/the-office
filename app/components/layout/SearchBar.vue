<script setup lang="ts">
import { computed, ref } from 'vue';
import { onKeyStroke } from '@vueuse/core';
import { SearchIcon } from '@lucide/vue';
import SearchPalette from '@/components/features/SearchPalette.vue';

const route = useRoute();
const palette = ref<InstanceType<typeof SearchPalette> | null>(null);

/** The search page has a field of its own. */
const redundant = computed(() => route.path.replace(/\/$/, '') === '/search');

onKeyStroke('/', (event) => {
  const target = event.target as HTMLElement;
  if (redundant.value || event.ctrlKey || event.metaKey || event.altKey) return;
  if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
  event.preventDefault();
  palette.value?.open();
});
</script>

<template>
  <!-- Keeps its space when hidden, so the navigation does not shift. -->
  <div :class="{ invisible: redundant }">
    <button type="button" class="trigger" aria-label="Search" @click="palette?.open()">
      <SearchIcon class="size-6 md:size-5" aria-hidden="true" />
      <span class="hidden md:inline">Search</span>
      <kbd
        aria-hidden="true"
        class="border-rule ml-auto hidden rounded border px-1.5 font-sans text-xs leading-5 md:inline"
        >/</kbd
      >
    </button>
    <SearchPalette ref="palette" />
  </div>
</template>

<style scoped>
.trigger {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem;
  border-radius: 0.5rem;
  color: var(--sc-muted);
  cursor: pointer;
}
.trigger:hover {
  color: var(--sc-ink);
}
.trigger:focus-visible {
  outline: 2px solid var(--sc-link);
}
@media (min-width: 48rem) {
  .trigger {
    width: 13rem;
    padding: 0.45rem 0.6rem 0.45rem 0.75rem;
    border: 1px solid var(--sc-rule);
    font-size: 0.95rem;
  }
  .trigger:hover {
    border-color: color-mix(in oklch, var(--sc-muted) 45%, var(--sc-rule));
  }
}
</style>
