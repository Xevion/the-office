import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ImageRef } from '../../../app/types';

export interface ImageMeta {
  /** Size and mtime of the source file, to skip unchanged images. */
  stamp: string;
  width: number;
  height: number;
  placeholder: string;
}

/** Keyed by path under `app/assets/images`, e.g. `/episodes/01-05.jpg`. */
export type ImageMetaFile = Record<string, ImageMeta>;

export function imageMetaPath(rootDir: string): string {
  return join(rootDir, '.cache', 'images.json');
}

/** Empty before the first Nuxt run, in which case images simply have no preview. */
export function readImageMeta(rootDir: string): ImageMetaFile {
  const path = imageMetaPath(rootDir);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ImageMetaFile) : {};
}

export function toImageRef(images: ImageMetaFile, src: string): ImageRef {
  const meta = images[src];
  if (!meta) return { src };
  return { src, width: meta.width, height: meta.height, placeholder: meta.placeholder };
}
