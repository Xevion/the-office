# the-office

A static site for browsing episode scripts and quotes from NBC's "The Office".

## Stack

- [Nuxt 4](https://nuxt.com/) (Vue 3, `<script setup lang="ts">`)
- Tailwind CSS v4
- [@nuxt/ui](https://ui.nuxt.com/) and shadcn-vue components
- [FlexSearch](https://github.com/nextapps-de/flexsearch) for client-side quote search
- Built and deployed as a fully static site via `nuxt generate`

## Running locally

This project uses pnpm.

```
pnpm install
pnpm dev
```

To produce a static build:

```
pnpm generate
```

`pnpm build` produces a Node server build instead; the deployed site uses the static `generate` output.

## Data

Everything the site shows comes from three hand-editable sources under `data/`:

- `characters.toml` - one table per character slug: name, type, actor, summary, portrait and speaker color.
- `episodes.toml` - one table per episode, keyed by zero-padded season and number (`"01-05"`): title and description.
- `episodes/{season}-{episode}.jsonl` - the dialogue, one record per line.

A dialogue file holds two kinds of record. A scene header starts each scene, and carries `deleted` when the scene was cut:

```json
{ "scene": 53, "deleted": 13 }
```

A line names its speaker (`who`, a slug or a list of slugs) and what they say. `say` is a string, or a list that mixes speech with stage directions. `as` overrides the displayed name:

```json
{ "who": "kevin", "as": "{kevin}'s Computer", "say": [{ "act": "monkey noises" }] }
```

Two optional fields describe a whole line: `manner` is how it is delivered, and `to` is who it is said to. A direction that covers only part of a line stays inside `say`:

```json
{ "who": "michael", "manner": "on the phone", "say": "Yes, hello." }
{ "who": "pam", "to": "jim", "say": ["Look. ", { "act": "points" }, " There."] }
```

The schemas live in `server/utils/office/schema.ts`, and every file is validated on load. Counts, appearances and neighbors are computed by the accessor in `server/utils/office/`, never stored.

Original images live in `app/assets/images/`: one still per episode (`episodes/01-05.jpg`) and one portrait per character. Nuxt Image generates the sizes the site serves. A portrait's `focus` in `characters.toml` sets which part survives a square crop.

## Search

The search index is built from the same data into `public/_search/` whenever Nuxt starts or builds, and is rebuilt when a data file changes. The browser loads only the shards a query needs.

## Credit

Credit to [officequotes.net](https://www.officequotes.net/) for providing all quote data.

Credit to [imdb.com](https://www.imdb.com/title/tt0386676/) for episode descriptions.
