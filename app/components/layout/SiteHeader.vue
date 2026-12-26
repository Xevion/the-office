<script setup lang="ts">
import logoSrc from '@/assets/logo.svg';
import SearchBar from '@/components/layout/SearchBar.vue';

/** Whether the sidebar drawer is open; left out where there is no sidebar to open. */
const menu = defineModel<boolean | undefined>('menu', { default: undefined });

const links = useSiteLinks();
</script>

<template>
  <header
    class="border-rule bg-surface fixed top-0 right-0 left-0 z-40 flex h-(--header-h) items-center border-b px-4"
  >
    <div class="flex w-full items-center justify-between">
      <div class="flex items-center space-x-4">
        <button
          v-if="menu !== undefined"
          type="button"
          :aria-label="menu ? 'Close menu' : 'Open menu'"
          :aria-expanded="menu"
          aria-controls="site-sidebar"
          class="text-ink-muted hover:bg-hover hover:text-ink focus:ring-link rounded-md p-2 focus:ring-2 focus:outline-none focus:ring-inset lg:hidden"
          @click="menu = !menu"
        >
          <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        </button>

        <NuxtLink to="/" aria-label="The Office Quotes, home">
          <img :src="logoSrc" alt="" class="h-8 w-auto dark:invert" />
        </NuxtLink>
      </div>

      <nav
        aria-label="Main"
        class="font-display text-ink hidden items-center space-x-1 text-xl tracking-wide lowercase md:flex"
      >
        <NuxtLink
          v-for="link in links"
          :key="link.name"
          :to="link.href"
          class="hover:text-link border-b-2 px-3 pt-1 transition-[color]"
          :class="link.current ? 'text-link border-link' : 'border-transparent'"
        >
          {{ link.name }}
        </NuxtLink>
      </nav>

      <SearchBar />
    </div>
  </header>
</template>
