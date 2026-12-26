<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { SearchIcon } from '@lucide/vue';
import type { NuxtError } from '#app';
import Footer from '@/components/layout/Footer.vue';
import SiteHeader from '@/components/layout/SiteHeader.vue';

const props = defineProps<{ error: NuxtError }>();

const missing = computed(() => props.error.statusCode === 404);

const quote = computed(() =>
  missing.value
    ? {
        text: 'NOOOO! GOD! No, God, please no! No! No! NOOO!',
        href: '/episode/frame-toby#q-0-24',
        source: 'S5E8 Frame Toby',
      }
    : {
        text: 'What is happening? Oh, God, what is happening?',
        href: '/episode/christening#q-43-11',
        source: 'S7E7 Christening',
      },
);

const route = useRoute();
const router = useRouter();

// One built page answers every bad address, so it must not carry the address it was built from.
if (import.meta.prerender) delete useNuxtApp().payload.path;

const query = ref('');

onMounted(() => {
  // The last part of a mistyped address is usually the name of what they wanted.
  if (missing.value)
    query.value = (route.path.split('/').filter(Boolean).pop() ?? '').replace(/[-_]+/g, ' ');
});

function onSearch() {
  const q = query.value.trim();
  void router.push({ path: '/search', query: q ? { q } : {} });
}

function onReload() {
  window.location.reload();
}

useSeoMeta({
  title: () => `${missing.value ? 'Page not found' : 'Something went wrong'} - The Office Quotes`,
  robots: 'noindex',
});
</script>

<template>
  <div class="bg-page flex min-h-screen flex-col">
    <SiteHeader />
    <main class="mx-auto w-full max-w-3xl flex-1 px-4 pt-[calc(var(--header-h)+4rem)]">
      <p class="eyebrow">Error {{ error.statusCode }}</p>
      <h1 class="page-title mt-1">{{ missing ? 'Page not found' : 'Something went wrong' }}</h1>

      <figure class="border-rule mt-8 border-l-2 pl-5">
        <blockquote class="font-read text-ink text-xl leading-relaxed">{{ quote.text }}</blockquote>
        <figcaption class="text-ink-muted mt-2 text-sm">
          Michael Scott,
          <NuxtLink :to="quote.href" class="text-link hover:underline">{{ quote.source }}</NuxtLink>
        </figcaption>
      </figure>

      <p class="prose-read mt-8">
        <template v-if="missing">
          Nothing lives at this address. Search for what you were after, or start from
          <NuxtLink to="/episodes" class="text-link hover:underline">episodes</NuxtLink>
          or
          <NuxtLink to="/characters" class="text-link hover:underline">characters</NuxtLink>.
        </template>
        <template v-else>
          The page failed to load. Trying again often helps, or go back to the
          <NuxtLink to="/" class="text-link hover:underline">home page</NuxtLink>.
        </template>
      </p>

      <form v-if="missing" class="mt-5 flex gap-2" role="search" @submit.prevent="onSearch">
        <div class="relative flex-1">
          <SearchIcon
            class="text-ink-muted pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2"
          />
          <input
            v-model="query"
            type="text"
            enterkeyhint="search"
            autocomplete="off"
            aria-label="Search quotes, episodes and characters"
            class="border-rule bg-surface text-ink focus:border-link focus:ring-link w-full rounded-lg border py-2.5 pr-3 pl-10 focus:ring-1 focus:outline-none"
          />
        </div>
        <button type="submit" class="action">Search</button>
      </form>
      <button v-else type="button" class="action mt-5" @click="onReload">Try again</button>
    </main>
    <Footer />
  </div>
</template>

<style scoped>
.action {
  padding: 0.65rem 1.25rem;
  border-radius: 0.5rem;
  background: var(--sc-link);
  color: var(--sc-page);
  font-weight: 600;
  cursor: pointer;
}
.action:hover {
  opacity: 0.9;
}
</style>
