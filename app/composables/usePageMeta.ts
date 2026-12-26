import type { ImageRef } from '@/types';
import { toValue } from 'vue';
import type { MaybeRefOrGetter } from 'vue';

interface PageMeta {
  title: MaybeRefOrGetter<string>;
  description: MaybeRefOrGetter<string>;
  /** Shown in link previews. `wide` crops to a banner; `tall` keeps a portrait uncropped. */
  image?: { ref: ImageRef; shape: 'wide' | 'tall' };
}

const SITE_NAME = 'The Office Quotes';
const DEFAULT_IMAGE: NonNullable<PageMeta['image']> = {
  ref: { src: '/episodes/01-01.jpg' },
  shape: 'wide',
};

/** Page title, description and link preview. Call during setup: the image needs Nuxt's context. */
export function usePageMeta({ title, description, image: given }: PageMeta) {
  const image = given ?? DEFAULT_IMAGE;
  const { url } = useSiteConfig();
  const address = new URL(useRoute().path, url).href;
  const size = image.shape === 'wide' ? { width: 1200, height: 630 } : { width: 800 };
  const preview = useImage()(image.ref.src, { ...size, fit: 'cover', format: 'jpeg' });
  const fullTitle = () => {
    const page = toValue(title);
    return page === SITE_NAME ? page : `${page} - ${SITE_NAME}`;
  };

  useHead({ link: [{ rel: 'canonical', href: address }] });
  useSeoMeta({
    title: fullTitle,
    description,
    ogTitle: title,
    ogDescription: description,
    ogSiteName: SITE_NAME,
    ogType: 'website',
    // Previews are fetched from other sites, so both addresses have to be absolute.
    ogUrl: address,
    ogImage: new URL(preview, url).href,
    twitterCard: image.shape === 'wide' ? 'summary_large_image' : 'summary',
  });
}
