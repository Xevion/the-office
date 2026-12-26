/**
 * Deterministically regenerates data/characters.toml and data/episodes.toml
 * from data/normalization/ source files. No dialogue is touched or converted.
 *
 * Usage: node scripts/build-entities.ts
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stringify as stringifyToml } from 'smol-toml';

import {
  charactersFileSchema,
  episodesFileSchema,
  type CharacterProfileRecord,
  type CharacterType,
  type CharactersFile,
  type EpisodeMetaRecord,
  type EpisodesFile,
} from '../server/utils/office/schema.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const dataDir = join(repoRoot, 'data');
const normalizationDir = join(dataDir, 'normalization');

interface CharacterDescription {
  name: string;
  summary?: string;
  actor?: string;
}

interface EpisodeDescription {
  title: string;
  description: string;
}

function loadJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
}

function writeToml(file: object, outPath: string): void {
  writeFileSync(outPath, stringifyToml(file) + '\n', 'utf-8');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Hand-picked speaker hues for the core cast, the fast "who's talking" cue in
 * the script view. Light-mode values; everyone else falls back to neutral.
 * Kept deliberately small so the colors stay distinguishable.
 */
const COLORS: Record<string, string> = {
  michael: '#2f6fb0',
  dwight: '#8a7414',
  jim: '#2f8f76',
  pam: '#c0507e',
  andy: '#7a5aa8',
  kevin: '#b06a2e',
  angela: '#9a4f86',
  oscar: '#1f8296',
  ryan: '#4657a6',
  kelly: '#cc4a54',
  erin: '#d38a3a',
  stanley: '#6f5a3a',
  creed: '#6f7a34',
  meredith: '#b0563f',
  jan: '#a5385e',
  toby: '#5f7a88',
  holly: '#3f9a70',
  darryl: '#3a6f9a',
};

/** Character slugs with an existing portrait directory under public/img. */
function portraitSlugs(): Set<string> {
  const imgDir = join(repoRoot, 'public', 'img');
  return new Set(
    readdirSync(imgDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !/^\d{2}$/.test(entry.name))
      .map((entry) => entry.name),
  );
}

function buildCharactersFile(
  descriptions: Record<string, CharacterDescription>,
  types: Record<string, string | null>,
  portraits: Set<string>,
): CharactersFile {
  const file: CharactersFile = {};
  for (const slug of Object.keys(descriptions).sort()) {
    const description = descriptions[slug]!;
    // No described character currently lacks a meta type; this default only
    // guards against future normalization data drift.
    const type = (types[slug] ?? 'background') as CharacterType;

    const profile: CharacterProfileRecord = { name: description.name, type };
    if (description.actor) profile.actor = description.actor;
    if (description.summary) profile.summary = description.summary;
    if (COLORS[slug]) profile.color = COLORS[slug];
    if (portraits.has(slug)) profile.portrait = { src: `/img/${slug}/full.jpeg` };

    file[slug] = profile;
  }
  return file;
}

function buildEpisodesFile(seasons: Array<Array<EpisodeDescription | null>>): EpisodesFile {
  const file: EpisodesFile = {};
  seasons.forEach((season, s) => {
    season.forEach((entry, e) => {
      if (entry == null) return;
      const key = `${pad2(s + 1)}-${pad2(e + 1)}`;
      const meta: EpisodeMetaRecord = {
        title: entry.title,
        season: s + 1,
        number: e + 1,
        description: entry.description,
      };
      file[key] = meta;
    });
  });
  return file;
}

function main(): void {
  const descriptions = loadJson<Record<string, CharacterDescription>>(
    join(normalizationDir, 'character_descriptions.json'),
  );
  const types = loadJson<Record<string, string | null>>(
    join(normalizationDir, 'truth', 'meta.json'),
  );
  const episodeDescriptions = loadJson<Array<Array<EpisodeDescription | null>>>(
    join(normalizationDir, 'episode_descriptions.json'),
  );

  const charactersFile = buildCharactersFile(descriptions, types, portraitSlugs());
  charactersFileSchema.parse(charactersFile);
  writeToml(charactersFile, join(dataDir, 'characters.toml'));
  console.log(`Wrote ${Object.keys(charactersFile).length} characters to data/characters.toml`);

  const episodesFile = buildEpisodesFile(episodeDescriptions);
  episodesFileSchema.parse(episodesFile);
  writeToml(episodesFile, join(dataDir, 'episodes.toml'));
  console.log(`Wrote ${Object.keys(episodesFile).length} episodes to data/episodes.toml`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
