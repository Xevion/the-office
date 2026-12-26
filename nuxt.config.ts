import tailwindcss from '@tailwindcss/vite';
import { ensureImageMeta } from './server/utils/imageMeta';
import { ensureQuoteSearchIndex } from './server/utils/searchIndex';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  site: {
    url: 'https://the-office.xevion.dev',
    name: 'The Office',
  },
  css: [
    '~/assets/tailwind.css',
    '@fontsource-variable/source-sans-3/wght.css',
    '@fontsource-variable/source-serif-4/wght.css',
    '@fontsource-variable/source-serif-4/wght-italic.css',
  ],
  app: {
    head: { htmlAttrs: { lang: 'en' } },
  },
  routeRules: {
    '/seasons': { redirect: '/episodes' },
    '/_search/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/_search/manifest.json': { headers: { 'cache-control': 'no-cache' } },
  },
  nitro: {
    prerender: {
      crawlLinks: true,
      routes: ['/sitemap.xml', '/robots.txt', '/seasons'],
    },
  },
  hooks: {
    'build:before': async () => {
      await ensureImageMeta(process.cwd());
      ensureQuoteSearchIndex(process.cwd());
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  modules: [
    '@nuxt/test-utils',
    '@nuxt/ui',
    '@nuxt/eslint',
    '@nuxt/image',
    'shadcn-nuxt',
    '@nuxtjs/sitemap',
  ],
  image: {
    dir: 'assets/images',
    quality: 75,
  },
  shadcn: {
    prefix: '',
    componentDir: './app/components/ui',
  },
  typescript: {
    typeCheck: true,
  },
});
