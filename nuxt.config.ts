import tailwindcss from '@tailwindcss/vite';
import { useNuxt } from 'nuxt/kit';
import { ensureImageMeta } from './server/utils/imageMeta';
import { ensureQuoteSearchIndex } from './server/utils/searchIndex';

/** Matches no page, so prerendering it yields the finished error page. */
const ERROR_ROUTE = '/page-not-found';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  site: {
    url: 'https://the-office.xevion.dev',
    name: 'The Office Quotes',
  },
  css: [
    '~/assets/tailwind.css',
    '@fontsource-variable/source-sans-3/wght.css',
    '@fontsource-variable/source-serif-4/wght.css',
    '@fontsource-variable/source-serif-4/wght-italic.css',
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
      meta: [
        { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#161a21', media: '(prefers-color-scheme: dark)' },
      ],
    },
    // A stacking context for the app, so dialogs teleported to the body stay above the header.
    rootAttrs: { class: 'isolate' },
  },
  nitro: {
    prerender: {
      crawlLinks: true,
      routes: ['/', '/sitemap.xml', ERROR_ROUTE],
    },
  },
  hooks: {
    'build:before': async () => {
      await ensureImageMeta(process.cwd());
      const { dev, _prepare } = useNuxt().options;
      ensureQuoteSearchIndex(process.cwd(), { force: !dev && !_prepare });
    },
    // Nuxt Image also publishes its source folder, whose subfolders would shadow page URLs.
    'nitro:init': (nitro) => {
      nitro.options.publicAssets = nitro.options.publicAssets.filter(
        ({ dir }) => !dir.endsWith('assets/images'),
      );
      // Nuxt's own 404.html is blank until its scripts run, so the rendered error page replaces it.
      nitro.hooks.hook('prerender:generate', (route) => {
        if (route.route === '/404.html') route.skip = true;
        if (route.route !== ERROR_ROUTE || route.error?.statusCode !== 404) return;
        route.fileName = '/404.html';
        delete route.error;
      });
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  modules: ['@nuxtjs/color-mode', '@nuxt/eslint', '@nuxt/image', '@nuxtjs/sitemap'],
  colorMode: { classSuffix: '', disableTransition: true },
  image: {
    dir: 'assets/images',
    quality: 75,
    provider: 'office',
    providers: { office: { provider: '~/lib/imageProvider' } },
    // Still does the resizing, behind the route the provider points at.
    ipx: {},
  },
});
