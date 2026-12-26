<script setup lang="ts">
import AppImage from '@/components/common/AppImage.vue';
import type { Portrait } from '@/types';

defineProps<{ portrait: Portrait | null; name: string; priority?: boolean }>();
</script>

<template>
  <AppImage
    v-if="portrait"
    :image="portrait"
    :alt="name"
    :focus="portrait.focus"
    :priority="priority"
    sizes="360px"
    class="aspect-square"
  />
  <div
    v-else
    aria-hidden="true"
    class="bg-sunken font-display text-ink-muted flex aspect-square items-center justify-center text-5xl"
  >
    {{ name.charAt(0) }}
  </div>
</template>
