<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { VideoIcon } from '@lucide/vue';
import DynamicSpeaker from '@/components/features/DynamicSpeaker.vue';
import { isLongQuote, toParagraphs } from '@/lib/paragraphs';
import type { Segment } from '@/lib/paragraphs';
import type { Scene } from '@/types';

const props = defineProps<{
  scenes: Scene[];
  speakerIndex: Record<string, string>;
  colors: Record<string, string>;
  speakerWidth?: string | null;
}>();

interface SeparatorItem {
  kind: 'sep';
  key: string;
  label: string;
  loc: string | null;
  deleted: boolean;
}

interface LineItem {
  kind: 'line';
  key: string;
  id: string;
  annotated: boolean;
  speaker: string;
  characters: Record<string, string>;
  href: string | null;
  who: string;
  color: string | undefined;
  to: string | null;
  paragraphs: Segment[][];
  len: number;
  /** First line of a talking head, which carries the marker for the run. */
  interviewStart: boolean;
  /** A long quote that is the only one in its scene, set apart from dialogue. */
  speech: boolean;
}

interface DirectionItem {
  kind: 'direction';
  key: string;
  id: string;
  text: string;
}

type Item = SeparatorItem | LineItem | DirectionItem;

function sceneLabel(scene: Scene): string {
  if (scene.deleted) return `Deleted Scene ${scene.deleted}`;
  return scene.rerun ? `Scene ${scene.number}, rerun only` : `Scene ${scene.number}`;
}

const listFormat = new Intl.ListFormat('en-US');

const items = computed<Item[]>(() => {
  const list: Item[] = [];
  props.scenes.forEach((scene, sceneIndex) => {
    list.push({
      kind: 'sep',
      key: `s-${sceneIndex}`,
      label: sceneLabel(scene),
      loc: scene.loc ?? null,
      deleted: scene.deleted !== undefined,
    });
    let inInterview = false;
    const alone = scene.entries.filter((entry) => !('direction' in entry)).length === 1;
    scene.entries.forEach((quote, quoteIndex) => {
      if ('direction' in quote) {
        list.push({
          kind: 'direction',
          key: `d-${sceneIndex}-${quoteIndex}`,
          id: `q-${sceneIndex}-${quoteIndex}`,
          text: quote.direction,
        });
        return;
      }
      const interview = quote.mode === 'talking-head';
      const interviewStart = interview && !inInterview;
      inInterview = interview;
      const slugs = quote.isAnnotated ? Object.keys(quote.characters) : [quote.character];
      const primary = slugs[0] ?? '';
      list.push({
        kind: 'line',
        key: `q-${sceneIndex}-${quoteIndex}`,
        id: `q-${sceneIndex}-${quoteIndex}`,
        annotated: quote.isAnnotated,
        speaker: quote.speaker,
        characters: quote.isAnnotated ? quote.characters : {},
        href:
          !quote.isAnnotated && quote.character in props.speakerIndex
            ? `/characters/${quote.character}`
            : null,
        who: slugs.join(' '),
        color: props.colors[primary],
        to: quote.to ? listFormat.format(quote.to) : null,
        paragraphs: toParagraphs(quote.manner ? `[${quote.manner}] ${quote.text}` : quote.text),
        len: quote.text.length,
        interviewStart,
        speech: alone && isLongQuote(quote.text),
      });
    });
  });
  return list;
});

const route = useRoute();
const highlightId = ref<string | null>(null);
const copiedId = ref<string | null>(null);

let highlightTimer: ReturnType<typeof setTimeout> | undefined;
let copyTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  const target = route.hash.slice(1);
  if (!target || !items.value.some((item) => item.kind === 'line' && item.id === target)) return;
  const element = document.getElementById(target);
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
  const trigger = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-quote]');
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
  <div class="sc-script" :style="{ '--sc-speaker-w': speakerWidth ?? '9.5rem' }" @click="onCopy">
    <template v-for="item in items" :key="item.key">
      <div
        v-if="item.kind === 'sep'"
        class="sc-slug"
        :class="{ deleted: item.deleted }"
        data-scene-sep
      >
        <span class="sc-slug-label">
          {{ item.label }}
          <span v-if="item.loc" class="sc-slug-loc">&middot; {{ item.loc }}</span>
        </span>
        <span class="sc-slug-rule" />
      </div>

      <p v-else-if="item.kind === 'direction'" :id="item.id" class="sc-direction">
        <span class="sc-act">{{ item.text }}</span>
      </p>

      <div
        v-else
        :id="item.id"
        class="sc-line group"
        :class="{ highlighted: item.id === highlightId, speech: item.speech }"
        data-line
        :data-who="item.who"
        :data-len="item.len"
        :data-color="item.color"
      >
        <div class="sc-rail">
          <span
            v-if="item.interviewStart"
            class="sc-interview"
            role="img"
            aria-label="Talking head"
            title="Talking head"
          >
            <VideoIcon aria-hidden="true" />
          </span>
          <DynamicSpeaker
            v-if="item.annotated"
            :speaker="item.speaker"
            :characters="item.characters"
            :speaker-index="speakerIndex"
            :colors="colors"
          />
          <NuxtLink
            v-else-if="item.href"
            :to="item.href"
            class="sc-name speaker-ink"
            :style="{ '--speaker': item.color }"
            >{{ item.speaker }}</NuxtLink
          >
          <span v-else class="sc-name speaker-ink" :style="{ '--speaker': item.color }">{{
            item.speaker
          }}</span>
        </div>

        <div class="sc-body">
          <p v-for="(segments, at) in item.paragraphs" :key="at">
            <span v-if="item.to && at === 0" class="sc-to">to {{ item.to }}</span>
            <template v-for="(segment, index) in segments" :key="index"
              ><span v-if="segment.act" class="sc-act">{{ segment.text.slice(1, -1) }}</span
              ><template v-else>{{ segment.text }}</template></template
            >
          </p>
        </div>

        <a
          :href="`#${item.id}`"
          :data-quote="item.id"
          aria-label="Copy link to this line"
          class="sc-copy"
        >
          <span v-if="copiedId === item.id" class="sc-copied">Copied</span>
          <svg
            v-else
            viewBox="0 0 24 24"
            fill="none"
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
      </div>
    </template>
  </div>
</template>

<style scoped>
.sc-script {
  font-family: var(--sc-read);
}

.sc-slug {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  margin: 1.9rem 0 0.6rem;
}
.sc-slug:first-child {
  margin-top: 0.4rem;
}
.sc-slug-label {
  flex: 0 0 auto;
  font-family: var(--sc-label);
  font-size: 0.78rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--sc-muted);
}
.sc-slug-loc {
  color: var(--sc-faint);
}
.sc-slug-rule {
  flex: 1 1 auto;
  height: 1px;
  background: var(--sc-rule);
}
.sc-slug.deleted .sc-slug-label {
  color: var(--sc-rose);
}
.sc-slug.deleted .sc-slug-rule {
  background: color-mix(in oklch, var(--sc-rose) 35%, var(--sc-rule));
}

.sc-line {
  display: grid;
  grid-template-columns: var(--sc-speaker-w) 1fr auto;
  gap: 0 1.4rem;
  padding: 0.42rem 0.5rem;
  border-radius: 0.3rem;
  scroll-margin-top: calc(var(--header-h) + 2rem);
  transition: background-color 0.2s;
}
.sc-line:hover {
  background: color-mix(in oklch, var(--sc-muted) 6%, transparent);
}
.sc-line.highlighted {
  background: var(--sc-highlight);
}

.sc-rail {
  text-align: right;
  padding-top: 0.16rem;
  font-family: var(--sc-label);
  font-size: 0.92rem;
  line-height: 1.4;
}
.sc-interview {
  display: inline-block;
  margin-right: 0.4rem;
  color: var(--sc-faint);
  vertical-align: -0.1em;
}
.sc-interview svg {
  width: 0.9rem;
  height: 0.9rem;
}
.sc-direction {
  padding: 0.42rem 0.5rem;
  padding-left: calc(var(--sc-speaker-w) + 1.9rem);
  line-height: 1.6;
}
.sc-name {
  font-weight: 600;
  text-decoration: none;
}
a.sc-name:hover {
  text-decoration: underline;
}

.sc-body {
  min-width: 0;
  max-width: 37rem;
  font-size: 1.02rem;
  line-height: 1.6;
  color: var(--sc-ink);
}
.sc-body p + p {
  margin-top: 0.4rem;
}

.sc-line.speech {
  grid-template-columns: 1fr auto;
  padding-block: 0.6rem;
  padding-left: calc(var(--sc-speaker-w) + 1.9rem);
}
.sc-line.speech .sc-rail {
  grid-column: 1 / -1;
  padding: 0 0 0.3rem;
  text-align: left;
}
.sc-line.speech .sc-body {
  max-width: 34rem;
  font-size: 1.08rem;
  line-height: 1.7;
}
.sc-line.speech .sc-body p + p {
  margin-top: 0.8rem;
}
.sc-to {
  margin-right: 0.6em;
  font-family: var(--sc-label);
  font-size: 0.85rem;
  color: var(--sc-muted);
}
.sc-act {
  font-style: italic;
  color: var(--sc-muted);
  font-size: 0.95em;
}
.sc-act::before {
  content: '[';
  color: var(--sc-faint);
  margin-right: 0.05em;
}
.sc-act::after {
  content: ']';
  color: var(--sc-faint);
  margin-left: 0.05em;
}

.sc-copy {
  align-self: start;
  padding-top: 0.2rem;
  color: var(--sc-faint);
  opacity: 0;
  transition: opacity 0.15s;
}
.sc-copy svg {
  width: 0.95rem;
  height: 0.95rem;
}
.sc-line:hover .sc-copy,
.sc-copy:focus {
  opacity: 0.85;
}
.sc-copied {
  font-family: var(--sc-label);
  font-size: 0.68rem;
  color: var(--sc-gold);
}

@media (max-width: 34rem) {
  .sc-line {
    grid-template-columns: 1fr auto;
    gap: 0.1rem 0.8rem;
  }
  .sc-rail {
    grid-column: 1 / -1;
    text-align: left;
  }
  .sc-direction,
  .sc-line.speech {
    padding-left: 0.5rem;
  }
}

@media (max-width: 34rem), (hover: none) {
  .sc-copy {
    opacity: 0.7;
  }
}
</style>
