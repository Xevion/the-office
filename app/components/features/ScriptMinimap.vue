<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{ container: HTMLElement | null }>();

interface Bar {
  top: number;
  height: number;
  width: number;
  color: string | undefined;
  sep: boolean;
}

/** Height of the fixed site header, which hides the top of the page. */
const HEADER = 64;
const MIN_VIEW = 24;

const bars = ref<Bar[]>([]);
const viewTop = ref(0);
const viewHeight = ref(0);
const dragging = ref(false);
const trackEl = ref<HTMLElement | null>(null);

// Page geometry cached by build(), so scrolling never forces a layout read.
let scriptTop = 0;
let scriptHeight = 0;
let trackHeight = 0;

/** Distance from the top of the viewport box to the pointer while dragging. */
let grabOffset = 0;
let layoutObserver: ResizeObserver | undefined;

function build() {
  const container = props.container;
  const track = trackEl.value;
  if (!container || !track) return;
  const box = container.getBoundingClientRect();
  scriptTop = box.top + window.scrollY;
  scriptHeight = box.height;
  trackHeight = track.clientHeight;
  if (!scriptHeight || !trackHeight) return;

  const scale = trackHeight / scriptHeight;
  bars.value = Array.from(
    container.querySelectorAll<HTMLElement>('[data-line], [data-scene-sep]'),
    (el) => {
      const rect = el.getBoundingClientRect();
      const top = (rect.top - box.top) * scale;
      if ('sceneSep' in el.dataset) {
        return { top, height: 1, width: 100, color: undefined, sep: true };
      }
      return {
        top,
        height: Math.max(rect.height * scale - 0.5, 1),
        width: Math.min(100, 18 + Number(el.dataset.len) / 2.5),
        color: el.dataset.color,
        sep: false,
      };
    },
  );
  sync();
}

function sync() {
  if (!scriptHeight || !trackHeight) return;
  const scale = trackHeight / scriptHeight;
  const height = Math.min(trackHeight, Math.max((window.innerHeight - HEADER) * scale, MIN_VIEW));
  const top = (window.scrollY + HEADER - scriptTop) * scale;
  viewHeight.value = height;
  viewTop.value = Math.min(Math.max(top, 0), trackHeight - height);
}

function scrollToView(top: number) {
  const clamped = Math.min(Math.max(top, 0), trackHeight - viewHeight.value);
  window.scrollTo({
    top: (clamped / trackHeight) * scriptHeight + scriptTop - HEADER,
    behavior: 'instant',
  });
  sync();
}

function pointerY(event: PointerEvent): number {
  return event.clientY - trackEl.value!.getBoundingClientRect().top;
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  // Stops the press from starting a text selection on the page.
  event.preventDefault();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  const y = pointerY(event);
  const onBox = y >= viewTop.value && y <= viewTop.value + viewHeight.value;
  grabOffset = onBox ? y - viewTop.value : viewHeight.value / 2;
  dragging.value = true;
  if (!onBox) scrollToView(y - grabOffset);
}

function onPointerMove(event: PointerEvent) {
  if (dragging.value) scrollToView(pointerY(event) - grabOffset);
}

function onPointerEnd() {
  dragging.value = false;
}

onMounted(() => {
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', build);
  // Late fonts and the episode still both change the page height after mount.
  layoutObserver = new ResizeObserver(build);
  layoutObserver.observe(document.body);
});

watch(() => props.container, build, { flush: 'post' });

onBeforeUnmount(() => {
  window.removeEventListener('scroll', sync);
  window.removeEventListener('resize', build);
  layoutObserver?.disconnect();
});
</script>

<template>
  <aside
    class="sc-minimap"
    :class="{ dragging }"
    aria-hidden="true"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerEnd"
    @pointercancel="onPointerEnd"
    @lostpointercapture="onPointerEnd"
  >
    <div ref="trackEl" class="sc-mm-track">
      <div
        v-for="(bar, i) in bars"
        :key="i"
        :class="bar.sep ? 'sc-mm-sep' : 'sc-mm-bar speaker-bar'"
        :style="{
          top: `${bar.top}px`,
          height: `${bar.height}px`,
          width: `${bar.width}%`,
          '--speaker': bar.color,
        }"
      />
      <div
        v-show="viewHeight > 0"
        class="sc-mm-view"
        :style="{ transform: `translateY(${viewTop}px)`, height: `${viewHeight}px` }"
      />
    </div>
  </aside>
</template>

<style scoped>
.sc-minimap {
  position: fixed;
  right: 0;
  top: 9.5rem;
  bottom: 1.5rem;
  width: 4.5rem;
  padding: 0 0.75rem;
  display: none;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  z-index: 20;
}
@media (min-width: 85rem) {
  .sc-minimap {
    display: block;
  }
}
.sc-mm-track {
  position: relative;
  height: 100%;
}
.sc-mm-bar,
.sc-mm-sep {
  position: absolute;
  left: 0;
  pointer-events: none;
}
.sc-mm-bar {
  opacity: 0.6;
  transition: opacity 0.15s;
}
.sc-minimap:hover .sc-mm-bar,
.dragging .sc-mm-bar {
  opacity: 0.9;
}
.sc-mm-sep {
  background: var(--sc-rule);
}
.sc-mm-view {
  position: absolute;
  top: 0;
  left: -0.35rem;
  right: -0.35rem;
  cursor: grab;
  border-radius: 3px;
  background: color-mix(in oklch, var(--sc-muted) 18%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--sc-muted) 45%, transparent);
}
.sc-minimap:hover .sc-mm-view {
  background: color-mix(in oklch, var(--sc-muted) 26%, transparent);
}
.dragging,
.dragging .sc-mm-view {
  cursor: grabbing;
}
</style>
