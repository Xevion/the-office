<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';
import EpisodeRow from '@/components/features/EpisodeRow.vue';
import type { SeasonDetail } from '@/types';
import { computed } from 'vue';

const route = useRoute();
const idParam = route.params.id;
const seasonNumber = Number(Array.isArray(idParam) ? idParam[0] : idParam);

if (!Number.isInteger(seasonNumber)) {
  throw createError({ statusCode: 404, statusMessage: 'Season not found', fatal: true });
}

const { data } = await useFetch<SeasonDetail>(() => `/api/seasons/${seasonNumber}`, {
  key: () => `season:${seasonNumber}`,
});

if (!data.value) {
  throw createError({ statusCode: 404, statusMessage: 'Season not found', fatal: true });
}

const season = computed(() => data.value!);

usePageMeta({
  title: `Season ${seasonNumber}`,
  description: () =>
    `All ${season.value.episodeCount} episodes from season ${seasonNumber} of The Office (US).`,
  image: { ref: season.value.episodes[0]!.still, shape: 'wide' },
});
</script>

<template>
  <div>
    <Breadcrumb
      :items="[
        { text: 'Home', to: '/' },
        { text: 'Episodes', to: '/episodes' },
        { text: `Season ${seasonNumber}` },
      ]"
    />
    <div class="mx-auto max-w-4xl px-4 py-6">
      <p class="eyebrow">
        {{ season.episodeCount }} {{ season.episodeCount === 1 ? 'episode' : 'episodes' }}
      </p>
      <h1 class="page-title mt-1">Season {{ seasonNumber }}</h1>

      <div class="divide-rule border-rule mt-6 flex flex-col divide-y border-y">
        <EpisodeRow v-for="episode in season.episodes" :key="episode.slug" :episode="episode" />
      </div>
    </div>
  </div>
</template>
