import tailwindcss from '@tailwindcss/vite';
import { ensureQuoteSearchIndex } from './server/utils/searchIndex';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  site: {
    url: 'https://the-office.xevion.dev',
    name: 'The Office',
  },
  css: ['~/assets/tailwind.css', '@fontsource-variable/roboto-slab', '@fontsource/open-sans'],
  routeRules: {
    '/_search/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/_search/manifest.json': { headers: { 'cache-control': 'no-cache' } },
  },
  nitro: {
    prerender: {
      crawlLinks: true,
      routes: ['/sitemap.xml', '/robots.txt'],
    },
    typescript: {
      // scripts/convert-episode.ts imports with a `.ts` extension so it can run
      // directly via `node scripts/convert-episode.ts`; the server tsconfig
      // typechecks it transitively through the office test suite's import.
      tsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
    },
  },
  hooks: {
    'build:before': () => {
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
    '@pinia/nuxt',
  ],
  shadcn: {
    prefix: '',
    componentDir: './app/components/ui',
  },
  typescript: {
    typeCheck: true,
  },
});
