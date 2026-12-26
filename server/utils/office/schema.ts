import { z } from 'zod';

export const characterTypeSchema = z.enum(['main', 'recurring', 'background', 'meta']);

export const portraitSchema = z
  .object({
    src: z.string(),
    focus: z.object({ x: z.number(), y: z.number() }).optional(),
  })
  .strict();

export const characterProfileSchema = z
  .object({
    name: z.string().min(1),
    type: characterTypeSchema,
    actor: z.string().min(1).optional(),
    full_name: z.string().optional(),
    /** Label in scripts, where the default would be unclear or is not what they go by. */
    short_name: z.string().min(1).optional(),
    role: z.string().optional(),
    aliases: z.array(z.string()).optional(),
    summary: z.string().optional(),
    color: z.string().optional(),
    portrait: portraitSchema.optional(),
    links: z.record(z.string(), z.string()).optional(),
  })
  .strict();

/** Someone with lines but no page of their own. */
export const speakerSchema = z
  .object({ name: z.string().min(1), type: z.enum(['background', 'meta']) })
  .strict();

const slugSchema = z.string().regex(/^[a-z0-9-]+$/);

// Top-level file: slug -> profile.
export const charactersFileSchema = z.record(slugSchema, characterProfileSchema);

// Top-level file: slug -> speaker.
export const speakersFileSchema = z.record(slugSchema, speakerSchema);

export const episodeMetaSchema = z
  .object({
    title: z.string().min(1),
    season: z.number().int().positive(),
    number: z.number().int().positive(),
    description: z.string(),
    air_date: z.iso.date().optional(),
    directed_by: z.array(z.string()).optional(),
    written_by: z.array(z.string()).optional(),
  })
  .strict();

// Top-level file: "SS-EE" -> meta.
export const episodesFileSchema = z.record(z.string().regex(/^\d{2}-\d{2}$/), episodeMetaSchema);

export const actSchema = z.object({ act: z.string() }).strict();
export const saySchema = z.union([z.string(), z.array(z.union([z.string(), actSchema]))]);

export const sceneHeaderSchema = z
  .object({
    scene: z.number().int().positive(),
    deleted: z.number().int().positive().optional(),
    /** Cut from the first broadcast and shown only in the rerun. */
    rerun: z.literal(true).optional(),
    loc: z.string().optional(),
  })
  .strict();

export const lineSchema = z
  .object({
    who: z.union([z.string(), z.array(z.string()).min(1)]),
    as: z.string().optional(),
    mode: z.enum(['talking-head']).optional(),
    manner: z.string().optional(),
    to: z.union([z.string(), z.array(z.string())]).optional(),
    time: z.number().optional(),
    say: saySchema,
  })
  .strict();

// Each kind of record has a key the others lack (`scene`, `who`, `act`), and
// .strict() rejects a mix. A bare `act` is a direction that belongs to no speaker.
export const jsonlRecordSchema = z.union([sceneHeaderSchema, lineSchema, actSchema]);

export type CharacterType = z.infer<typeof characterTypeSchema>;
export type CharacterProfileRecord = z.infer<typeof characterProfileSchema>;
export type CharactersFile = z.infer<typeof charactersFileSchema>;
export type SpeakersFile = z.infer<typeof speakersFileSchema>;
export type EpisodeMetaRecord = z.infer<typeof episodeMetaSchema>;
export type EpisodesFile = z.infer<typeof episodesFileSchema>;
export type SayRecord = z.infer<typeof saySchema>;
export type SceneHeaderRecord = z.infer<typeof sceneHeaderSchema>;
export type LineRecord = z.infer<typeof lineSchema>;
export type DirectionRecord = z.infer<typeof actSchema>;
export type JsonlRecord = z.infer<typeof jsonlRecordSchema>;

export function parseJsonlLine(line: string): JsonlRecord {
  return jsonlRecordSchema.parse(JSON.parse(line));
}

export function isSceneHeader(record: JsonlRecord): record is SceneHeaderRecord {
  return 'scene' in record;
}

export function isDirection(record: JsonlRecord): record is DirectionRecord {
  return 'act' in record;
}

export function isLine(record: JsonlRecord): record is LineRecord {
  return 'who' in record;
}
