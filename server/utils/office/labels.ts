import type { People } from './derive';
import { isLine } from './schema';
import type { CharactersFile, JsonlRecord, SpeakersFile } from './schema';

/**
 * Short names for scripts, where the surrounding scene says who is meant.
 *
 * A `short_name` wins, then main characters go by first name, and everyone else keeps their name.
 */
export function buildLabels(speakers: SpeakersFile, characters: CharactersFile): People {
  const labels: People = { ...speakers };
  for (const [slug, { name, short_name, type }] of Object.entries(characters)) {
    labels[slug] = { name: short_name ?? (type === 'main' ? name.split(' ')[0]! : name) };
  }
  return labels;
}

/** Two people in one episode who would be labelled alike, as a message, or undefined. */
export function labelClash(labels: People, records: JsonlRecord[]): string | undefined {
  const owners = new Map<string, string>();
  for (const slug of records.filter(isLine).flatMap(({ who, to }) => [who, to ?? []].flat(2))) {
    const label = labels[slug]?.name ?? slug;
    const owner = owners.get(label);
    if (owner !== undefined && owner !== slug) {
      return `"${owner}" and "${slug}" are both labelled "${label}", so one needs a short_name`;
    }
    owners.set(label, slug);
  }
  return undefined;
}
