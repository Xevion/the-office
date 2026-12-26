<script setup lang="ts">
const links = [
  { name: 'GitHub', href: 'https://github.com/Xevion/the-office' },
  { name: 'Report Issues', href: 'https://github.com/Xevion/the-office/issues/new' },
  { name: 'Xevion.dev', href: 'https://xevion.dev' },
];
</script>

<template>
  <footer class="border-rule text-ink-muted mt-16 border-t py-8 text-sm">
    <ul class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <li v-for="(link, index) in links" :key="link.href" class="flex items-center gap-x-3">
        <span v-if="index !== 0" aria-hidden="true" class="text-ink-faint">|</span>
        <a :href="link.href" class="hover:text-ink transition-opacity">{{ link.name }}</a>
      </li>
    </ul>
  </footer>
</template>
