import { defineProvider } from '@nuxt/image/runtime';
import ipx from '@nuxt/image/runtime/providers/ipxStatic';

/**
 * IPX addresses, except that `~` joins the modifiers instead of `&`.
 *
 * Cloudflare redirects any asset address that holds an `&` to its escaped form.
 */
export default defineProvider(() => {
  const { getImage } = ipx();
  return {
    getImage(src, options, context) {
      const { url } = getImage(src, options, context);
      return { url: `/img${url.replaceAll('&', '~')}` };
    },
  };
});
