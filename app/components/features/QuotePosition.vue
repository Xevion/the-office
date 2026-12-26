<script setup lang="ts">
import { computed } from 'vue';
import { ClockIcon } from 'lucide-vue-next';

const props = defineProps<{ minutes: number }>();

const label = computed(() => (props.minutes < 1 ? 'near the start' : `~${props.minutes} min in`));
</script>

<template>
  <span
    class="text-ink-faint inline-flex items-center gap-1"
    title="Estimated from where this line falls in the episode"
  >
    <ClockIcon class="size-3 shrink-0" />
    <span class="tabular-nums">{{ label }}</span>
  </span>
</template>
