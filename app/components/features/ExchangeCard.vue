<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ShuffleIcon } from 'lucide-vue-next';
import DynamicSpeaker from '@/components/features/DynamicSpeaker.vue';
import type { Exchange, Quote } from '@/types';

const props = defineProps<{ exchanges: Exchange[]; colors: Record<string, string> }>();

const index = ref(0);
// The page is built once for everyone, so the random pick waits for the browser.
const picked = ref(false);

function shuffle() {
  if (props.exchanges.length < 2) return;
  const step = 1 + Math.floor(Math.random() * (props.exchanges.length - 1));
  index.value = (index.value + step) % props.exchanges.length;
}

onMounted(() => {
  shuffle();
  picked.value = true;
});

function speakerOf(quote: Quote) {
  if (quote.isAnnotated) return { speaker: quote.speaker, characters: quote.characters };
  return {
    speaker: `{${quote.character}}`,
    characters: { [quote.character]: quote.speaker },
  };
}

/** Splits out bracketed stage directions, which read in italics. */
function segments(quote: Quote): string[] {
  const text = quote.manner ? `[${quote.manner}] ${quote.text}` : quote.text;
  return text.split(/(\[[^\]]*\])/).filter(Boolean);
}
</script>

<template>
  <section
    v-if="exchanges[index]"
    class="border-rule bg-surface flex min-h-88 flex-col rounded-lg border p-5 sm:min-h-72 sm:p-6"
    aria-label="Random exchange"
  >
    <div :key="index" class="exchange flex-1" :class="{ invisible: !picked }" aria-live="polite">
      <div
        v-for="(quote, line) in exchanges[index]!.quotes"
        :key="line"
        class="mb-2.5 grid gap-x-5 sm:grid-cols-[8.5rem_1fr]"
      >
        <DynamicSpeaker
          v-bind="speakerOf(quote)"
          :speaker-index="{}"
          :colors="colors"
          class="text-[0.92rem] leading-7 sm:text-right"
        />
        <p class="font-read text-ink text-[1.05rem] leading-7">
          <template v-for="(segment, part) in segments(quote)" :key="part"
            ><em v-if="segment.startsWith('[')" class="text-ink-muted">{{ segment }}</em
            ><template v-else>{{ segment }}</template></template
          >
        </p>
      </div>
    </div>
    <div class="mt-4 flex items-center justify-between gap-4 text-sm">
      <NuxtLink
        :to="`/episode/${exchanges[index]!.episode.slug}#q-${exchanges[index]!.sceneIndex}-0`"
        class="text-link min-w-0 truncate hover:underline"
        :class="{ invisible: !picked }"
      >
        S{{ exchanges[index]!.episode.seasonNumber }}E{{ exchanges[index]!.episode.episodeNumber }}
        {{ exchanges[index]!.episode.title }}
      </NuxtLink>
      <button
        type="button"
        class="border-rule text-ink hover:border-link flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition-colors"
        @click="shuffle"
      >
        <ShuffleIcon class="size-4" />
        Another
      </button>
    </div>
  </section>
</template>

<style scoped>
.exchange:not(.invisible) {
  animation: appear 0.2s;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
</style>
