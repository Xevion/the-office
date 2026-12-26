<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ImageRef } from '@/types';

const props = withDefaults(
  defineProps<{
    image: ImageRef;
    alt: string;
    sizes: string;
    focus?: { x: number; y: number };
    /** For the main image of a page: loads at once, ahead of everything below it. */
    priority?: boolean;
  }>(),
  { focus: undefined },
);

const el = ref<HTMLElement | null>(null);

// Hidden only after mount, so the image still appears without JavaScript.
const waiting = ref(false);

onMounted(() => {
  const img = el.value?.querySelector('img');
  if (img && !img.complete) waiting.value = true;
});

const position = computed(() =>
  props.focus ? `${props.focus.x * 100}% ${props.focus.y * 100}%` : 'center',
);
</script>

<template>
  <div ref="el" class="app-image" :style="{ '--position': position }">
    <div
      v-if="image.placeholder"
      class="app-image-preview"
      :style="{ backgroundImage: `url(${image.placeholder})` }"
    />
    <NuxtImg
      :src="image.src"
      :alt="alt"
      :sizes="sizes"
      :width="image.width"
      :height="image.height"
      format="webp"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : undefined"
      decoding="async"
      :class="{ waiting }"
      @load="waiting = false"
      @error="waiting = false"
    />
  </div>
</template>

<style scoped>
.app-image {
  position: relative;
  overflow: hidden;
  background: var(--sc-sunken);
}
.app-image-preview,
.app-image :deep(img) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.app-image-preview {
  background-size: cover;
  background-position: var(--position);
  filter: blur(10px);
  transform: scale(1.1);
}
.app-image :deep(img) {
  object-fit: cover;
  object-position: var(--position);
  /* Keeps alt text from painting over the preview. */
  color: transparent;
  transition: opacity 0.3s;
}
.app-image :deep(img.waiting) {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .app-image :deep(img) {
    transition: none;
  }
}
</style>
