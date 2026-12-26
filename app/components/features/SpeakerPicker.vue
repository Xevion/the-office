<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { ChevronDownIcon } from '@lucide/vue';
import { formatCount } from '@/lib/utils';
import type { SpeakerOption } from '@/composables/useQuoteSearch';

const props = defineProps<{ options: SpeakerOption[] }>();
/** Slug of the chosen speaker, or an empty string. */
const model = defineModel<string>({ required: true });

const GAP = 6;
const EDGE = 16;

const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const open = ref(false);
const filter = ref('');
const active = ref(0);
const place = ref({ top: '0px', left: '0px' });

const chosen = computed(() => props.options.find(({ slug }) => slug === model.value));
const shown = computed(() => {
  const wanted = filter.value.trim().toLowerCase();
  return props.options.filter(({ name }) => name.toLowerCase().includes(wanted));
});

watch(filter, () => {
  active.value = 0;
});

function show() {
  if (!trigger.value || !panel.value) return;
  filter.value = '';
  active.value = Math.max(
    0,
    props.options.findIndex(({ slug }) => slug === model.value),
  );
  panel.value.showPopover();
  const box = trigger.value.getBoundingClientRect();
  const rightmost = document.documentElement.clientWidth - panel.value.offsetWidth - EDGE;
  place.value = {
    top: `${box.bottom + window.scrollY + GAP}px`,
    left: `${Math.max(EDGE, Math.min(box.left, rightmost))}px`,
  };
  void nextTick(() => {
    input.value?.focus({ preventScroll: true });
    reveal();
  });
}

function reveal() {
  panel.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function move(step: number) {
  const count = shown.value.length;
  if (count === 0) return;
  active.value = (active.value + step + count) % count;
  void nextTick(reveal);
}

function pick(slug: string | undefined) {
  if (slug === undefined) return;
  model.value = slug === model.value ? '' : slug;
  panel.value?.hidePopover();
  trigger.value?.focus();
}
</script>

<template>
  <div>
    <button
      ref="trigger"
      type="button"
      class="picker"
      :class="{ chosen }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="show"
    >
      <span class="truncate">{{ chosen?.name ?? 'Someone else' }}</span>
      <ChevronDownIcon class="text-ink-faint size-4 shrink-0" aria-hidden="true" />
    </button>

    <div
      ref="panel"
      popover="auto"
      class="panel"
      :style="place"
      @toggle="open = ($event as ToggleEvent).newState === 'open'"
    >
      <input
        id="speaker-filter"
        ref="input"
        v-model="filter"
        type="text"
        role="combobox"
        aria-label="Find a speaker"
        aria-autocomplete="list"
        aria-controls="speaker-list"
        :aria-expanded="open"
        :aria-activedescendant="shown.length ? `speaker-${active}` : undefined"
        autocomplete="off"
        placeholder="Find a speaker"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="pick(shown[active]?.slug)"
      />
      <ul id="speaker-list" role="listbox" aria-label="Speakers">
        <li
          v-for="(option, index) in shown"
          :id="`speaker-${index}`"
          :key="option.slug"
          role="option"
          :aria-selected="index === active"
          :class="{ current: option.slug === model }"
          @click="pick(option.slug)"
          @mousemove="active = index"
        >
          <span class="truncate">{{ option.name }}</span>
          <span class="lines">{{ formatCount(option.lines) }}</span>
        </li>
      </ul>
      <p v-if="shown.length === 0" class="text-ink-muted px-3 pb-3 text-sm">No one by that name.</p>
    </div>
  </div>
</template>

<style scoped>
.picker {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  max-width: 14rem;
  height: 100%;
  min-height: 2.25rem;
  padding: 0.25rem 0.6rem 0.25rem 0.75rem;
  border: 1px solid var(--sc-rule);
  border-radius: 0.5rem;
  font-size: 0.95rem;
  color: var(--sc-muted);
  cursor: pointer;
}
.picker:hover,
.picker[aria-expanded='true'] {
  background: var(--sc-hover);
  color: var(--sc-ink);
}
.picker:focus-visible {
  outline: 2px solid var(--sc-link);
  outline-offset: 1px;
}
.picker.chosen {
  border-color: var(--sc-link);
  background: var(--sc-link-soft);
  color: var(--sc-ink);
}
/* Positioned on the page, not the screen, so it scrolls along with its button. */
.panel {
  position: absolute;
  inset: auto;
  width: 17rem;
  margin: 0;
  border: 1px solid var(--sc-rule);
  border-radius: 0.625rem;
  background: var(--sc-surface);
  color: var(--sc-ink);
  box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.3);
  overflow: hidden;
}
.panel input {
  width: 100%;
  height: 2.75rem;
  padding: 0 0.9rem;
  border-bottom: 1px solid var(--sc-rule);
  font-size: 1rem;
  outline: none;
}
.panel input::placeholder {
  color: var(--sc-faint);
}
.panel ul {
  max-height: 17rem;
  padding: 0.35rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.panel li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 2.25rem;
  padding: 0 0.6rem;
  border-radius: 0.375rem;
  font-size: 0.95rem;
  cursor: pointer;
}
.panel li[aria-selected='true'] {
  background: var(--sc-hover);
}
.panel li.current {
  color: var(--sc-link);
}
.lines {
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  color: var(--sc-faint);
}
@media (max-width: 40rem) {
  .picker,
  .panel li {
    min-height: 2.5rem;
  }
}
</style>
