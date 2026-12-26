import type { People } from './derive';
import { isLine } from './schema';
import type { CharacterProfileRecord, CharactersFile, JsonlRecord, SpeakersFile } from './schema';

/** A `short_name` wins, then main characters go by first name, and everyone else keeps their name. */
export function labelOf({ name, short_name, type }: CharacterProfileRecord): string {
  return short_name ?? (type === 'main' ? name.split(' ')[0]! : name);
}

/** Short names for scripts, where the surrounding scene says who is meant. */
export function buildLabels(speakers: SpeakersFile, characters: CharactersFile): People {
  const labels: People = { ...speakers };
  for (const [slug, profile] of Object.entries(characters)) {
    labels[slug] = { name: labelOf(profile) };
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
