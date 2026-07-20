<script setup lang="ts">
import Breadcrumb from '@/components/common/Breadcrumb.vue';

const breadcrumbs = [{ text: 'Home', to: '/' }, { text: 'About' }];
</script>

<template>
  <div>
    <Breadcrumb :items="breadcrumbs" />
    <div class="mx-auto max-w-3xl px-4 py-6">
      <h1 class="font-display text-3xl text-gray-900">About</h1>

      <section class="mt-6">
        <h2 class="font-display text-xl text-gray-900">What is this?</h2>
        <p class="mt-2 text-gray-600">
          This site is a searchable archive of quotes and episode information from The Office (US).
          It started as a project to learn Vue and API design, and it has stuck around as something
          I keep coming back to and improving.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-xl text-gray-900">How does it work?</h2>
        <p class="mt-2 text-gray-600">
          Browse seasons and episodes from the sidebar or the
          <NuxtLink to="/episodes" class="text-blue-600 hover:underline">episodes page</NuxtLink>,
          look up a character on the
          <NuxtLink to="/characters" class="text-blue-600 hover:underline">characters page</NuxtLink
          >, or use the search bar to find a specific quote.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-xl text-gray-900">Data and credits</h2>
        <p class="mt-2 text-gray-600">
          Quote data comes from
          <a href="https://www.officequotes.net/" class="text-blue-600 hover:underline"
            >officequotes.net</a
          >. Episode descriptions come from
          <a href="https://www.imdb.com/" class="text-blue-600 hover:underline">imdb.com</a>.
          Neither site is affiliated with this project.
        </p>
      </section>

      <section class="mt-6">
        <h2 class="font-display text-xl text-gray-900">Source and issues</h2>
        <p class="mt-2 text-gray-600">
          The code for this site is on
          <a href="https://github.com/Xevion/the-office" class="text-blue-600 hover:underline"
            >GitHub</a
          >. Found a wrong or missing quote? Open an
          <a
            href="https://github.com/Xevion/the-office/issues/new"
            class="text-blue-600 hover:underline"
            >issue</a
          >.
        </p>
      </section>
    </div>
  </div>
</template>
