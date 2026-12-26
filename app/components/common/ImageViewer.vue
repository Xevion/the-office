<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { XIcon } from 'lucide-vue-next';
import type { ImageRef } from '@/types';

// The link and the teleported dialog are two roots, so attributes need a target.
defineOptions({ inheritAttrs: false });
const props = defineProps<{ image: ImageRef; alt: string }>();

const img = useImage();
const fullUrl = computed(() => img(props.image.src, { width: 1600, format: 'webp', quality: 85 }));

const dialog = ref<HTMLDialogElement | null>(null);
const open = ref(false);
const loaded = ref(false);

/** Opens the dialog on a plain click, and leaves "open in new tab" clicks to the link. */
async function onOpen(event: MouseEvent) {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  open.value = true;
  await nextTick();
  dialog.value?.showModal();
}

function onClosed() {
  open.value = false;
  loaded.value = false;
}
</script>

<template>
  <a
    v-bind="$attrs"
    :href="fullUrl"
    :aria-label="`View full-size photo of ${alt}`"
    class="viewer-trigger"
    @click="onOpen"
  >
    <slot />
  </a>

  <Teleport to="body">
    <dialog
      v-if="open"
      ref="dialog"
      class="viewer"
      :aria-label="alt"
      @close="onClosed"
      @click="dialog?.close()"
    >
      <div
        class="viewer-frame"
        :style="{
          '--ratio': (image.width ?? 1) / (image.height ?? 1),
          backgroundImage: image.placeholder ? `url(${image.placeholder})` : undefined,
        }"
      >
        <img :src="fullUrl" :alt="alt" :class="{ loaded }" @load="loaded = true" />
      </div>
      <button type="button" class="viewer-close" aria-label="Close" autofocus>
        <XIcon class="size-6" />
      </button>
    </dialog>
  </Teleport>
</template>

<style scoped>
.viewer-trigger {
  display: block;
  cursor: zoom-in;
}
.viewer {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-out;
}
.viewer[open] {
  display: grid;
  place-items: center;
}
.viewer::backdrop {
  background: rgb(0 0 0 / 0.85);
}
.viewer-frame {
  width: min(92vw, calc(90vh * var(--ratio)));
  aspect-ratio: var(--ratio);
  overflow: hidden;
  border-radius: 0.5rem;
  background-size: cover;
}
.viewer-frame img {
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 0.25s;
}
.viewer-frame img.loaded {
  opacity: 1;
}
.viewer-close {
  position: fixed;
  top: 1rem;
  right: 1rem;
  padding: 0.5rem;
  border-radius: 999px;
  background: rgb(0 0 0 / 0.6);
  color: white;
  cursor: pointer;
}
</style>
