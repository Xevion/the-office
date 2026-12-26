# the-office

A static site for browsing episode scripts and quotes from NBC's "The Office".

## Stack

- [Nuxt 4](https://nuxt.com/) (Vue 3, `<script setup lang="ts">`)
- Tailwind CSS v4
- [FlexSearch](https://github.com/nextapps-de/flexsearch) for client-side quote search
- Built as a fully static site, served by Cloudflare Workers static assets

## Running locally

This project uses pnpm and needs Node 26 or newer.

```
pnpm install
pnpm dev
```

`pnpm check` runs the formatter, linter, type checker and tests.

To produce the static site, check it for broken links and oversized files, and serve it the way Cloudflare does:

```
pnpm build
pnpm check:site
pnpm preview
```

To run all of those checks, build and deploy (after `pnpm exec wrangler login`):

```
pnpm run deploy
```

`wrangler.jsonc` sets the domain and routing, `public/_headers` sets caching and security headers, and `public/_redirects` holds redirects.

CI runs the same checks but does not deploy. To make it deploy each push to `master`, set the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and the repository variable `DEPLOY_FROM_CI` to `true`.

## Data

Everything the site shows comes from four hand-editable sources under `data/`:

- `characters.toml` - one table per character slug: name, type, actor, summary, portrait and speaker color.
- `speakers.toml` - everyone else who speaks but has no page of their own, by slug: a name, and whether they are a `background` person or a `meta` label such as "Everyone".
- `episodes.toml` - one table per episode, keyed by zero-padded season and number (`"01-05"`): title, description, air date, directors and writers.
- `episodes/{season}-{episode}.jsonl` - the dialogue, one record per line.

A dialogue file holds three kinds of record. A scene header starts each scene. It carries `deleted` when the scene was cut (several scenes can share one number, because the source groups them), or `rerun` when only the rerun included it:

```json
{ "scene": 53, "deleted": 13 }
```

A line names its speaker (`who`, a slug or a list of slugs) and what they say. `say` is a string, or a list that mixes speech with stage directions. `as` overrides the displayed name:

```json
{ "who": "kevin", "as": "{kevin}'s Computer", "say": [{ "act": "monkey noises" }] }
```

Three optional fields describe a whole line: `manner` is how it is delivered, `to` is who it is said to, and `mode` is `talking-head` when it is spoken to the documentary crew. A direction that covers only part of a line stays inside `say`:

```json
{ "who": "michael", "manner": "on the phone", "say": "Yes, hello." }
{ "who": "pam", "to": "jim", "say": ["Look. ", { "act": "points" }, " There."] }
```

A direction that belongs to no speaker is a record of its own. It keeps its place in the scene but does not count as a quote:

```json
{ "act": "Everyone claps" }
```

The schemas live in `server/utils/office/schema.ts`, and every file is validated on load. Loading fails on a slug missing from both `characters.toml` and `speakers.toml`, on an empty scene, and on scenes numbered out of order. Counts, appearances and neighbors are computed by the accessor in `server/utils/office/`, never stored.

Original images live in `app/assets/images/`: one still per episode (`episodes/01-05.jpg`) and one portrait per character. Nuxt Image generates the sizes the site serves. A portrait's `focus` in `characters.toml` sets which part survives a square crop.

## Search

The search index is built from the same data into `public/_search/` whenever Nuxt starts or builds, and is rebuilt when a data file changes. The browser loads only the shards a query needs.

## Credit

The quotes started from transcripts on officequotes.net (now offline) and have been heavily reworked since. Some episode descriptions come from IMDb.
