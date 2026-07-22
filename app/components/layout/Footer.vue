<script setup lang="ts">
const links = [
  { name: 'GitHub', href: 'https://github.com/Xevion/the-office' },
  { name: 'Report Issues', href: 'https://github.com/Xevion/the-office/issues/new' },
  { name: 'Xevion.dev', href: 'https://xevion.dev' },
];
</script>

<template>
  <footer class="mt-16 border-t border-gray-200 py-8 text-sm text-gray-500">
    <ul class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <li v-for="(link, index) in links" :key="link.href" class="flex items-center gap-x-3">
        <span v-if="index !== 0" aria-hidden="true" class="text-gray-300">|</span>
        <a :href="link.href" class="transition-opacity hover:text-gray-700">{{ link.name }}</a>
      </li>
    </ul>
  </footer>
</template>
