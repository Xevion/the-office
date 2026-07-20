# the-office

A static site for browsing episode scripts and quotes from NBC's "The Office".

## Stack

- [Nuxt 4](https://nuxt.com/) (Vue 3, `<script setup lang="ts">`)
- Tailwind CSS v4
- [@nuxt/ui](https://ui.nuxt.com/) and shadcn-vue components
- [FlexSearch](https://github.com/nextapps-de/flexsearch) for client-side quote search (planned, not yet wired up)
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

All episode, quote, and character data lives under `public/json/` as static JSON, read at build time:

- `public/json/episodes.json` - episode summaries across 9 seasons, including per-episode character appearance counts. There are 186 slots, two of which are null (season 4 episode 8 and season 5 episode 18), so 184 episodes have data.
- `public/json/{season}/{episode}.json` - full scene and quote data for a single episode, zero-padded (e.g. `public/json/01/01.json`). The two null episodes have no file.
- `public/json/characters.json` - all 90 characters with name, actor, summary, and appearance count.
- `public/json/character/{slug}.json` - the same data for a single character.

Episode and character images live under `public/img/`.

Search over quotes and episodes is planned but not implemented yet.

## Credit

Credit to [officequotes.net](https://www.officequotes.net/) for providing all quote data.

Credit to [imdb.com](https://www.imdb.com/title/tt0386676/) for episode descriptions.
