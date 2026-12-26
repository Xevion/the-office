<script setup lang="ts">
import SeasonList from '@/components/layout/SeasonList.vue';
import { onKeyStroke, useScrollLock } from '@vueuse/core';
import { onMounted, watch } from 'vue';

const links = useSiteLinks();

/** Only matters below the `lg` width, where the sidebar is a drawer. */
const open = defineModel<boolean>('open', { required: true });

onKeyStroke('Escape', () => {
  open.value = false;
});

onMounted(() => {
  const locked = useScrollLock(document.body);
  watch(open, (value) => {
    locked.value = value;
  });
});
</script>

<template>
  <aside id="site-sidebar" class="site-sidebar" :class="{ open }">
    <nav class="border-rule border-b px-3 py-4 md:hidden" aria-label="Main">
      <NuxtLink
        v-for="link in links"
        :key="link.href"
        :to="link.href"
        class="font-display text-ink hover:bg-hover block rounded-md px-3 py-2 text-lg"
        :class="{ 'text-link': link.current }"
      >
        {{ link.name }}
      </NuxtLink>
    </nav>
    <SeasonList class="px-3 py-5" />
  </aside>

  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-20 bg-black/50 lg:hidden" @click="open = false" />
  </Transition>
</template>

<style scoped>
.site-sidebar {
  position: fixed;
  top: var(--header-h);
  bottom: 0;
  left: 0;
  z-index: 30;
  width: min(18rem, 85vw);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--sc-rule) transparent;
  border-right: 1px solid var(--sc-rule);
  background: var(--sc-page);
}
@media (max-width: 63.99rem) {
  /* Hidden, not just off screen, so its links leave the tab order. */
  .site-sidebar {
    visibility: hidden;
    transform: translateX(-100%);
    transition:
      transform 0.2s ease,
      visibility 0.2s;
  }
  .site-sidebar.open {
    visibility: visible;
    transform: none;
  }
}
@media (min-width: 64rem) {
  .site-sidebar {
    position: sticky;
    z-index: auto;
    flex-shrink: 0;
    height: calc(100vh - var(--header-h));
  }
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .site-sidebar {
    transition: none;
  }
}
</style>
