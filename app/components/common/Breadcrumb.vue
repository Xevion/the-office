<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue';

defineProps<{ items: { text: string; to?: string }[] }>();
</script>

<template>
  <nav aria-label="Breadcrumb" class="bg-sunken w-full px-4 py-3">
    <ol class="text-ink-muted flex flex-wrap items-center gap-1.5 text-sm break-words sm:gap-2.5">
      <template v-for="(item, index) in items" :key="item.text">
        <li v-if="index !== 0" aria-hidden="true">
          <ChevronRightIcon class="size-3.5" />
        </li>
        <li>
          <NuxtLink
            v-if="index !== items.length - 1"
            :to="item.to"
            class="hover:text-ink transition-colors"
          >
            {{ item.text }}
          </NuxtLink>
          <span v-else aria-current="page">{{ item.text }}</span>
        </li>
      </template>
    </ol>
  </nav>
</template>
