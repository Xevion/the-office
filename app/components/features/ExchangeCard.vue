<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowRightIcon, ShuffleIcon } from '@lucide/vue';
import AppImage from '@/components/common/AppImage.vue';
import DynamicSpeaker from '@/components/features/DynamicSpeaker.vue';
import type { Exchange, Quote } from '@/types';

const props = defineProps<{ exchanges: Exchange[]; colors: Record<string, string> }>();

/** How many scenes the built page carries, for `pickBeforePaint` to choose from. */
const STARTERS = 8;
const SIZES = 'xs:100vw sm:640px';

const nuxt = useNuxtApp();
const image = useImage();

/** The scenes in the order they come up. Shared, so coming back shows the same scene. */
const order = useState<number[]>('home-scenes', () => []);
const at = useState('home-scene', () => 0);

// The page is built once for everyone, so a first visit chooses among the starters instead.
const choosing = ref(import.meta.server || nuxt.isHydrating);
const shuffled = ref(false);
if (!choosing.value && !order.value.length) {
  deal(Math.floor(Math.random() * props.exchanges.length));
}

/** Spread through the show, as the scenes themselves are. */
function starters(): number[] {
  const total = props.exchanges.length;
  const count = Math.min(STARTERS, total);
  return Array.from({ length: count }, (_, i) => Math.floor((i * total) / count));
}

const shown = computed(() => {
  const ids = choosing.value ? starters() : [order.value[at.value]!];
  return ids.map((id) => ({ id, exchange: props.exchanges[id]! }));
});

const root = ref<HTMLElement | null>(null);

// Runs inline while the page is parsed, so the random scene is there from the first paint.
const pickBeforePaint = `{
  const card = document.currentScript.parentElement;
  const scenes = card.querySelectorAll('.scene');
  scenes[Math.floor(Math.random() * scenes.length)].dataset.current = '';
  card.dataset.picked = '';
}`;

/** Puts every scene in a random order after `first`, so none repeats until all were shown. */
function deal(first: number) {
  const rest = [...props.exchanges.keys()].filter((id) => id !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  order.value = [first, ...rest];
  at.value = 0;
}

const following = () => (at.value + 1) % order.value.length;

const stillSizes = ({ still }: Exchange) =>
  image.getSizes(still.src, {
    sizes: SIZES,
    modifiers: {
      format: 'webp',
      quality: image.options.quality,
      width: still.width,
      height: still.height,
    },
  });

// The static build only makes images it is asked for, and most scenes are never in its HTML.
if (import.meta.server) props.exchanges.forEach(stillSizes);

/** Fetches the next still ahead of the click. */
function prepareNext() {
  const { srcset, sizes } = stillSizes(props.exchanges[order.value[following()]!]!);
  Object.assign(new Image(), { sizes, srcset });
}

function next() {
  shuffled.value = true;
  at.value = following();
  prepareNext();
}

onMounted(() => {
  if (choosing.value) {
    const scenes = [...(root.value?.querySelectorAll<HTMLElement>('.scene') ?? [])];
    const current = scenes.findIndex((scene) => scene.dataset.current !== undefined);
    deal(starters()[Math.max(0, current)]!);
    choosing.value = false;
  }
  prepareNext();
});

/** First names for the cast, whose slugs are their first names; others stay whole. */
function shortName(slug: string, name: string): string {
  const first = name.split(' ')[0]!;
  return first.toLowerCase() === slug ? first : name;
}

function speakerOf(quote: Quote) {
  const characters = quote.isAnnotated ? quote.characters : { [quote.character]: quote.speaker };
  return {
    speaker: quote.isAnnotated ? quote.speaker : `{${quote.character}}`,
    characters: Object.fromEntries(
      Object.entries(characters).map(([slug, name]) => [slug, shortName(slug, name)]),
    ),
  };
}

/** Speech and stage directions; italics mark a direction, so its brackets go. */
function segments(quote: Quote): { text: string; act: boolean }[] {
  const text = quote.manner ? `[${quote.manner}] ${quote.text}` : quote.text;
  return text
    .split(/(\[[^\]]*\])/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('[') ? { text: part.slice(1, -1), act: true } : { text: part, act: false },
    );
}
</script>

<template>
  <section
    v-if="exchanges.length"
    ref="root"
    class="exchange border-rule bg-surface overflow-hidden rounded-xl border"
    :class="{ choosing, shuffled }"
    aria-label="Random scene"
    aria-live="polite"
  >
    <div v-for="{ id, exchange } in shown" :key="id" class="scene">
      <NuxtLink :to="`/episode/${exchange.episode.slug}`" class="still">
        <AppImage :image="exchange.still" alt="" :sizes="SIZES" class="h-full w-full" />
        <span class="caption">
          <span class="block text-sm text-white/80">
            Season {{ exchange.episode.seasonNumber }}, Episode {{ exchange.episode.episodeNumber }}
          </span>
          <span class="font-display block text-xl leading-snug text-balance">
            {{ exchange.episode.title }}
          </span>
        </span>
      </NuxtLink>

      <div class="script">
        <div v-for="(quote, line) in exchange.quotes" :key="line" class="line">
          <DynamicSpeaker
            v-bind="speakerOf(quote)"
            :speaker-index="exchange.speakerIndex"
            :colors="colors"
            class="text-[0.95rem] leading-snug"
          />
          <NuxtLink
            :to="`/episode/${exchange.episode.slug}#q-${exchange.sceneIndex}-${line}`"
            class="quote font-read text-ink text-[1.09rem] leading-[1.5]"
          >
            <template v-for="(segment, part) in segments(quote)" :key="part"
              ><em v-if="segment.act" class="text-ink-muted text-[0.94em]">{{ segment.text }}</em
              ><template v-else>{{ segment.text }}</template></template
            >
          </NuxtLink>
        </div>
      </div>

      <NuxtLink
        :to="`/episode/${exchange.episode.slug}#q-${exchange.sceneIndex}-0`"
        class="action more text-ink-muted hover:text-ink"
      >
        Read on
        <ArrowRightIcon class="size-4" />
      </NuxtLink>
    </div>
    <component :is="'script'" v-if="choosing" v-bind="{ innerHTML: pickBeforePaint }" />
    <button type="button" class="action another text-link hover:bg-link-soft" @click="next">
      <ShuffleIcon class="size-4" />
      Another scene
    </button>
  </section>
</template>

<style scoped>
.exchange {
  position: relative;
}
/* Until a scene is picked the first one shows, which also covers no JavaScript. */
.choosing:not([data-picked]) .scene:not(:first-child),
.choosing[data-picked] .scene:not([data-current]) {
  display: none;
}
.shuffled .scene {
  animation: appear 0.2s;
}
.still {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 16 / 9;
}
.still::after {
  content: '';
  position: absolute;
  inset: 0;
}
.still .app-image {
  transition: scale 0.4s;
}
.still:hover .app-image {
  scale: 1.03;
}
.caption {
  position: absolute;
  inset: auto 0 0;
  padding: 4.5rem 1.5rem 1.1rem;
  color: #fff;
  background: linear-gradient(transparent, rgb(0 0 0 / 0.55) 45%, rgb(0 0 0 / 0.85));
}

/* One name column per scene, as wide as its longest name. */
.script {
  display: grid;
  grid-template-columns: fit-content(5.5rem) 1fr;
  align-content: center;
  gap: 0.1rem 1rem;
  margin: 0 1.5rem;
  padding: 1.1rem 0;
  border-bottom: 1px solid var(--sc-rule);
}
.line {
  position: relative;
  display: grid;
  margin: 0 -0.65rem;
  padding: 0.3rem 0.65rem;
  border-radius: 0.375rem;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;
}
.line:hover {
  background: var(--sc-hover);
}
/* The whole row opens the line; the name sits above it with its own link. */
.quote::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.quote:focus-visible {
  outline: none;
}
.quote:focus-visible::after,
.still:focus-visible::after,
.action:focus-visible {
  outline: 2px solid var(--sc-link);
  outline-offset: -2px;
}
.line :deep(a.sc-name) {
  position: relative;
  z-index: 1;
  transition: color 0.15s;
}
.line :deep(a.sc-name:hover) {
  color: var(--sc-ink);
  text-decoration: none;
}
.action {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.25rem;
  padding: 0 0.65rem;
  border-radius: 0.375rem;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    color 0.15s,
    background-color 0.15s;
}
.more {
  width: fit-content;
  margin: 0.6rem 0.85rem;
}
.another {
  position: absolute;
  right: 0.85rem;
  bottom: 0.6rem;
}
@media (min-width: 48rem) {
  .scene {
    display: grid;
    grid-template: 1fr auto / 19rem 1fr;
    min-height: 23.5rem;
  }
  .still {
    grid-row: 1 / -1;
    aspect-ratio: auto;
  }
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .shuffled .scene {
    animation: none;
  }
  .still .app-image {
    transition: none;
  }
}
</style>
