<script setup lang="ts">
import { ref, watch } from 'vue';
import Footer from '@/components/layout/Footer.vue';
import SiteHeader from '@/components/layout/SiteHeader.vue';
import SiteSidebar from '@/components/layout/SiteSidebar.vue';

const sidebarOpen = ref(false);

const route = useRoute();
watch(
  () => route.fullPath,
  () => {
    sidebarOpen.value = false;
  },
);
</script>

<template>
  <div class="bg-page min-h-screen">
    <SiteHeader v-model:menu="sidebarOpen" />

    <div class="flex pt-(--header-h)">
      <SiteSidebar v-model:open="sidebarOpen" />

      <div class="flex min-h-[calc(100vh-var(--header-h))] min-w-0 flex-1 flex-col">
        <main class="flex-1">
          <NuxtPage />
        </main>
        <Footer />
      </div>
    </div>
  </div>
</template>
