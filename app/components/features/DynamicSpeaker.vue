<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  speaker: string;
  characters: Record<string, string>;
  speakerIndex: Record<string, string>;
  colors: Record<string, string>;
}>();

type Segment = { slug: string; name: string; link: boolean } | { text: string };

const segments = computed<Segment[]>(() =>
  props.speaker
    .split(/({[^}]+})/)
    .filter((part) => part.length > 0)
    .map((part) => {
      if (!part.startsWith('{')) return { text: part };
      const slug = part.slice(1, -1);
      const name = props.characters[slug];
      if (!name) return { text: slug };
      return { slug, name, link: slug in props.speakerIndex };
    }),
);
</script>

<template>
  <span>
    <template v-for="(segment, index) in segments" :key="index"
      ><NuxtLink
        v-if="'slug' in segment && segment.link"
        :to="`/characters/${segment.slug}`"
        class="sc-name speaker-ink"
        :style="{ '--speaker': colors[segment.slug] }"
        >{{ segment.name }}</NuxtLink
      ><span
        v-else-if="'slug' in segment"
        class="sc-name speaker-ink"
        :style="{ '--speaker': colors[segment.slug] }"
        >{{ segment.name }}</span
      ><span v-else class="sc-conj">{{ segment.text }}</span></template
    >
  </span>
</template>

<style scoped>
.sc-name {
  font-weight: 700;
  text-decoration: none;
}
a.sc-name:hover {
  text-decoration: underline;
}
.sc-conj {
  color: var(--sc-faint);
  font-weight: 400;
}
</style>
