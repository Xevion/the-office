<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';

const breadcrumbs = [{ text: 'Home', to: '/' }, { text: 'About' }];

usePageMeta({
  title: 'About',
  description:
    'What this archive of The Office quotes is, how it works, and where its data comes from.',
});
</script>

<template>
  <div>
    <Breadcrumb :items="breadcrumbs" />
    <div class="mx-auto max-w-3xl px-4 py-6">
      <h1 class="page-title">About</h1>

      <section class="mt-6">
        <h2 class="font-display text-ink text-xl">What is this?</h2>
        <p class="prose-read mt-2">
          This site is a searchable archive of quotes and episode information from The Office (US).
          It started as a project to learn Vue and API design, and it has stuck around as something
          I keep coming back to and improving.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-ink text-xl">How does it work?</h2>
        <p class="prose-read mt-2">
          Browse seasons and episodes from the sidebar or the
          <NuxtLink to="/episodes" class="text-link hover:underline">episodes page</NuxtLink>, look
          up a character on the
          <NuxtLink to="/characters" class="text-link hover:underline">characters page</NuxtLink>,
          or use the search bar to find a specific quote.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-ink text-xl">Data and credits</h2>
        <p class="prose-read mt-2">
          Quote data comes from
          <a href="https://www.officequotes.net/" class="text-link hover:underline"
            >officequotes.net</a
          >. Episode descriptions come from
          <a href="https://www.imdb.com/" class="text-link hover:underline">imdb.com</a>. Neither
          site is affiliated with this project.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-ink text-xl">Source and issues</h2>
        <p class="prose-read mt-2">
          The code for this site is on
          <a href="https://github.com/Xevion/the-office" class="text-link hover:underline">GitHub</a
          >. Found a wrong or missing quote? Open an
          <a
            href="https://github.com/Xevion/the-office/issues/new"
            class="text-link hover:underline"
            >issue</a
          >.
        </p>
      </section>
    </div>
  </div>
</template>
