import { computed } from 'vue';

const pages = [
  { name: 'Home', href: '/', section: /^\/$/ },
  { name: 'Episodes', href: '/episodes', section: /^\/(episodes?|season)(\/|$)/ },
  { name: 'Characters', href: '/characters', section: /^\/characters(\/|$)/ },
  { name: 'About', href: '/about', section: /^\/about/ },
];

export interface SiteLink {
  name: string;
  href: string;
  /** Whether the page being viewed belongs to this link's section. */
  current: boolean;
}

export function useSiteLinks() {
  const route = useRoute();
  return computed<SiteLink[]>(() =>
    pages.map(({ name, href, section }) => ({ name, href, current: section.test(route.path) })),
  );
}
