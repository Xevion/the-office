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
    role: z.string().optional(),
    aliases: z.array(z.string()).optional(),
    summary: z.string().optional(),
    color: z.string().optional(),
    portrait: portraitSchema.optional(),
    links: z.record(z.string(), z.string()).optional(),
  })
  .strict();

// Top-level file: slug -> profile.
export const charactersFileSchema = z.record(
  z.string().regex(/^[a-z0-9-]+$/),
  characterProfileSchema,
);

export const episodeMetaSchema = z
  .object({
    title: z.string().min(1),
    season: z.number().int().positive(),
    number: z.number().int().positive(),
    description: z.string(),
    air_date: z.string().optional(),
    directed_by: z.string().optional(),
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
    loc: z.string().optional(),
  })
  .strict();

export const lineSchema = z
  .object({
    who: z.union([z.string(), z.array(z.string()).min(1)]),
    as: z.string().optional(),
    mode: z.string().optional(),
    manner: z.string().optional(),
    to: z.union([z.string(), z.array(z.string())]).optional(),
    time: z.number().optional(),
    say: saySchema,
  })
  .strict();

// A jsonl line is one or the other. Under .strict() the two are disjoint
// (scene header has `scene`+no `who`; line has `who`+no `scene`), so a plain
// union is unambiguous; discriminate by presence of `scene` when parsing.
export const jsonlRecordSchema = z.union([sceneHeaderSchema, lineSchema]);

export type CharacterType = z.infer<typeof characterTypeSchema>;
export type CharacterProfileRecord = z.infer<typeof characterProfileSchema>;
export type CharactersFile = z.infer<typeof charactersFileSchema>;
export type EpisodeMetaRecord = z.infer<typeof episodeMetaSchema>;
export type EpisodesFile = z.infer<typeof episodesFileSchema>;
export type SayRecord = z.infer<typeof saySchema>;
export type SceneHeaderRecord = z.infer<typeof sceneHeaderSchema>;
export type LineRecord = z.infer<typeof lineSchema>;
export type JsonlRecord = z.infer<typeof jsonlRecordSchema>;

export function parseJsonlLine(line: string): JsonlRecord {
  return jsonlRecordSchema.parse(JSON.parse(line));
}

export function isSceneHeader(record: JsonlRecord): record is SceneHeaderRecord {
  return 'scene' in record;
}
