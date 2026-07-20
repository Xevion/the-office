import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ImageVariant, PortraitVariant } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/ /g, '-')
    .replace(/[^\w-]+/g, '');
}

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** Locale is pinned so prerendered markup matches whatever locale the browser happens to use. */
export function formatCount(n: number) {
  return n.toLocaleString('en-US');
}

export function episodeImage(
  seasonNumber: number,
  episodeNumber: number,
  variant: ImageVariant = 'full',
) {
  return `/img/${pad2(seasonNumber)}/${pad2(episodeNumber)}/${variant}.jpeg`;
}

export function characterPortrait(slug: string, variant: PortraitVariant = 'face') {
  return `/img/${slug}/${variant}.jpeg`;
}
