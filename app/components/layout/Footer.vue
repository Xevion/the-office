<script setup lang="ts">
defineProps<{ links: { name: string; href: string }[] }>();

const project = [
  { name: 'Source on GitHub', href: 'https://github.com/Xevion/the-office' },
  { name: 'Report an issue', href: 'https://github.com/Xevion/the-office/issues/new' },
  { name: 'xevion.dev', href: 'https://xevion.dev' },
];
</script>

<template>
  <footer class="border-rule text-ink-muted mt-16 border-t text-sm">
    <div
      class="mx-auto grid max-w-4xl grid-cols-2 gap-x-10 gap-y-8 px-4 py-10 sm:grid-cols-[1fr_auto_auto]"
    >
      <div class="col-span-2 sm:col-span-1">
        <p class="font-display text-ink text-xl">the office</p>
        <p class="mt-2 max-w-xs leading-relaxed">
          A searchable archive of dialogue from every episode of The Office (US). Quotes from
          <a href="https://www.officequotes.net/" class="text-link hover:underline"
            >officequotes.net</a
          >, descriptions from
          <a href="https://www.imdb.com/" class="text-link hover:underline">IMDb</a>.
        </p>
      </div>
      <nav aria-labelledby="footer-browse">
        <h2 id="footer-browse" class="eyebrow">Browse</h2>
        <ul class="mt-3 space-y-2">
          <li v-for="link in links" :key="link.href">
            <NuxtLink :to="link.href" class="hover:text-ink">{{ link.name }}</NuxtLink>
          </li>
        </ul>
      </nav>
      <nav aria-labelledby="footer-project">
        <h2 id="footer-project" class="eyebrow">Project</h2>
        <ul class="mt-3 space-y-2">
          <li v-for="link in project" :key="link.href">
            <a :href="link.href" class="hover:text-ink">{{ link.name }}</a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
</template>
