<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import DynamicSpeaker from '@/components/features/DynamicSpeaker.vue';
import type { Quote } from '@/types';

const props = defineProps<{
  quotes: Quote[];
  sceneIndex: number;
  speakerIndex: Record<string, string>;
  speakerWidth?: string | null;
}>();

interface Segment {
  text: string;
  direction: boolean;
}

interface Row {
  id: string;
  annotated: boolean;
  speaker: string;
  characters: Record<string, string>;
  href: string | null;
  segments: Segment[];
}

function segmentize(text: string): Segment[] {
  if (!text.includes('[')) return [{ text, direction: false }];
  return text
    .split(/(\[[^\]]*\])/)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, direction: part.startsWith('[') }));
}

const rows = computed<Row[]>(() =>
  props.quotes.map((quote, index) => {
    const id = `q-${props.sceneIndex}-${index}`;
    const segments = segmentize(quote.text);
    if (quote.isAnnotated) {
      return {
        id,
        annotated: true,
        speaker: quote.speaker,
        characters: quote.characters,
        href: null,
        segments,
      };
    }
    return {
      id,
      annotated: false,
      speaker: quote.speaker,
      characters: {},
      href: quote.character in props.speakerIndex ? `/characters/${quote.character}` : null,
      segments,
    };
  }),
);

const route = useRoute();
const highlightId = ref<string | null>(null);
const copiedId = ref<string | null>(null);

let highlightTimer: ReturnType<typeof setTimeout> | undefined;
let copyTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  const target = route.hash.slice(1);
  if (!target) return;
  const element = rows.value.some((row) => row.id === target)
    ? document.getElementById(target)
    : null;
  if (!element) return;
  element.scrollIntoView({ block: 'center' });
  highlightId.value = target;
  highlightTimer = setTimeout(() => {
    highlightId.value = null;
  }, 2500);
});

onBeforeUnmount(() => {
  clearTimeout(highlightTimer);
  clearTimeout(copyTimer);
});

async function onCopy(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  const trigger = target?.closest<HTMLElement>('[data-quote]');
  const id = trigger?.dataset.quote;
  if (!id || !navigator.clipboard) return;
  await navigator.clipboard.writeText(`${window.location.origin}${route.path}#${id}`);
  copiedId.value = id;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedId.value = null;
  }, 1500);
}
</script>

<template>
  <ul
    class="divide-y divide-gray-100"
    :style="{ '--speaker-w': speakerWidth ?? '10rem' }"
    @click="onCopy"
  >
    <li
      v-for="row in rows"
      :id="row.id"
      :key="row.id"
      class="group flex scroll-mt-32 flex-col gap-x-4 px-3 py-2 transition-colors sm:flex-row sm:px-4"
      :class="[
        row.id === highlightId ? 'bg-amber-100' : 'hover:bg-gray-50',
        row.annotated ? 'border-l-2 border-blue-200 bg-gray-50/60' : '',
      ]"
    >
      <div class="shrink-0 text-sm font-semibold sm:w-[var(--speaker-w)] sm:pt-px sm:text-right">
        <DynamicSpeaker
          v-if="row.annotated"
          :speaker="row.speaker"
          :characters="row.characters"
          :speaker-index="speakerIndex"
          class="text-gray-500 italic"
        />
        <NuxtLink v-else-if="row.href" :to="row.href" class="text-blue-700 hover:underline">
          {{ row.speaker }}
        </NuxtLink>
        <span v-else class="text-gray-700">{{ row.speaker }}</span>
      </div>

      <p class="min-w-0 flex-1 text-gray-800" :class="row.annotated ? 'italic' : ''">
        <template v-for="(segment, index) in row.segments" :key="index">
          <em v-if="segment.direction" class="text-gray-500">{{ segment.text }}</em>
          <template v-else>{{ segment.text }}</template>
        </template>
      </p>

      <a
        :href="`#${row.id}`"
        :data-quote="row.id"
        aria-label="Copy link to this quote"
        class="mt-1 shrink-0 self-start text-xs text-gray-400 opacity-70 transition-opacity hover:text-blue-600 focus:opacity-100 sm:mt-0 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <span v-if="copiedId === row.id" class="font-medium text-blue-600">Copied</span>
        <svg
          v-else
          class="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1m-1.5-4.2a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"
          />
        </svg>
      </a>
    </li>
  </ul>
</template>
