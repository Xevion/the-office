import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
// Relative import: nuxt.config.ts loads this under jiti, before the @/ alias resolves.
import { imageMetaPath, readImageMeta } from './office/images';
import type { ImageMeta, ImageMetaFile } from './office/images';

const PLACEHOLDER_WIDTH = 16;
const PLACEHOLDER_QUALITY = 90;

/** Reads an image's size and encodes a tiny inline preview of it. */
async function describe(file: string, stamp: string): Promise<ImageMeta> {
  const image = sharp(file);
  const { width, height } = await image.metadata();
  const preview = await image
    .resize(PLACEHOLDER_WIDTH)
    .webp({ quality: PLACEHOLDER_QUALITY, smartSubsample: true })
    .toBuffer();
  return {
    stamp,
    width,
    height,
    placeholder: `data:image/webp;base64,${preview.toString('base64')}`,
  };
}

/** Refreshes the size and preview of every source image that changed since the last run. */
export async function ensureImageMeta(rootDir: string): Promise<void> {
  const imagesDir = join(rootDir, 'app', 'assets', 'images');
  const previous = readImageMeta(rootDir);
  const next: ImageMetaFile = {};
  let changed = 0;

  for (const folder of readdirSync(imagesDir)) {
    for (const name of readdirSync(join(imagesDir, folder))) {
      const src = `/${folder}/${name}`;
      const file = join(imagesDir, folder, name);
      const info = statSync(file);
      const stamp = `${PLACEHOLDER_QUALITY}:${info.size}:${Math.round(info.mtimeMs)}`;
      const known = previous[src];
      if (known?.stamp === stamp) {
        next[src] = known;
        continue;
      }
      next[src] = await describe(file, stamp);
      changed += 1;
    }
  }

  const total = Object.keys(next).length;
  if (changed === 0 && total === Object.keys(previous).length) return;
  const outPath = imageMetaPath(rootDir);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(next));
  console.log(`[images] previewed ${changed} of ${total} images`);
}
