<script setup lang="ts">
defineProps<{ line: { speaker: string; color?: string } }>();
</script>

<template>
  <span class="speaker-ink font-sans" :style="{ '--speaker': line.color }">{{ line.speaker }}</span>
</template>
