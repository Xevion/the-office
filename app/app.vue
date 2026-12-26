<script setup lang="ts">
import SiteSidebar from '@/components/layout/SiteSidebar.vue';
import Footer from '@/components/layout/Footer.vue';
import { ref, watch } from 'vue';
import logoSrc from '@/assets/logo.svg';
import SearchBar from '@/components/layout/SearchBar.vue';

const sidebarOpen = ref(false);

const toggleSidebar = () => {
  sidebarOpen.value = !sidebarOpen.value;
};

const closeSidebar = () => {
  sidebarOpen.value = false;
};

const route = useRoute();
watch(() => route.fullPath, closeSidebar);

const headings = [
  { name: 'Home', href: '/' },
  { name: 'Episodes', href: '/episodes' },
  { name: 'Characters', href: '/characters' },
  { name: 'Seasons', href: '/seasons' },
  { name: 'About', href: '/about' },
];
</script>

<template>
  <div class="bg-page min-h-screen">
    <header
      class="border-rule bg-surface fixed top-0 right-0 left-0 z-40 flex h-24 items-center border-b px-4 py-3"
    >
      <div class="flex w-full items-center justify-between">
        <div class="flex items-center space-x-4">
          <button
            type="button"
            :aria-label="sidebarOpen ? 'Close menu' : 'Open menu'"
            :aria-expanded="sidebarOpen"
            aria-controls="site-sidebar"
            class="text-ink-muted hover:bg-hover hover:text-ink focus:ring-link rounded-md p-2 focus:ring-2 focus:outline-none focus:ring-inset lg:hidden"
            @click="toggleSidebar"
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

          <div class="flex">
            <img
              :src="logoSrc"
              alt="The Office Logo"
              class="mr-6 h-full max-w-[225px] py-4 dark:invert"
            />
          </div>
        </div>

        <nav
          class="font-display text-ink hidden items-center space-x-2 text-2xl tracking-widest lowercase md:flex"
        >
          <NuxtLink
            v-for="heading in headings"
            :key="heading.name"
            :to="heading.href"
            class="hover:text-link px-3 py-2 transition-[color]"
          >
            {{ heading.name }}
          </NuxtLink>
        </nav>

        <div class="hidden items-center md:flex">
          <SearchBar />
        </div>
      </div>
    </header>

    <div class="flex pt-24">
      <SiteSidebar v-model:open="sidebarOpen" :links="headings" />

      <div class="flex min-h-[calc(100vh-6rem)] min-w-0 flex-1 flex-col">
        <main class="flex-1">
          <NuxtPage />
        </main>
        <Footer :links="headings" />
      </div>
    </div>
  </div>
</template>
