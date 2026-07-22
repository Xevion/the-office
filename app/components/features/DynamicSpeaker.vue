<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  speaker: string;
  characters: Record<string, string>;
  speakerIndex: Record<string, string>;
}>();

type Segment = { slug: string; name: string } | { text: string };

const segments = computed<Segment[]>(() =>
  props.speaker
    .split(/({[^}]+})/)
    .filter((part) => part.length > 0)
    .map((part) => {
      if (!part.startsWith('{')) return { text: part };
      const slug = part.slice(1, -1);
      const name = props.characters[slug];
      if (!name) return { text: slug };
      return slug in props.speakerIndex ? { slug, name } : { text: name };
    }),
);
</script>

<template>
  <span>
    <template v-for="(segment, index) in segments" :key="index">
      <NuxtLink
        v-if="'slug' in segment"
        :to="`/characters/${segment.slug}`"
        class="font-semibold text-blue-700 hover:underline"
      >
        {{ segment.name }}
      </NuxtLink>
      <span v-else>{{ segment.text }}</span>
    </template>
  </span>
</template>
