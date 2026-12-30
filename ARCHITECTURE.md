# Architecture

The codebase is split into two layers: **ddd-core** (shared app, build tooling, types, and a working reference conference) and a **fork** (the actual conference — content, theme, year configs, wrangler bindings). Each layer lives in its own git repo. Forks embed core as a git subtree under `core/`.

This repo (`dddperth`) is one such fork. Other forks (e.g. a hypothetical `dddadelaide`) follow the same shape.

> **The shared layer is documented once, in [`core/ARCHITECTURE.md`](core/ARCHITECTURE.md).** Go there for the full
> repo layout, the `@conference/*` path aliases, the runtime-vs-build manifest contract, the wrangler layout, the
> "what lives where" decision tree, and the subtree skills.
>
> This file covers only what is specific to _this_ fork. It deliberately doesn't restate the shared material — the
> two files used to be near-identical, and the copies drifted (the root one still described a `/pull-upstream`
> skill that had been renamed to `/core-pull` long before).

## What this fork owns

Everything under `conference/`. Core never edits it, so a `/core-pull` won't touch it:

```
conference/
  manifest.ts              runtime manifest: public, socials, brand, conferences
  build-manifest.ts        build manifest: theme refs, content paths, brand assets, deployment names
  brand/                   DDD PERTH wordmark + three hero Ds (SVG)
  config/                  public.ts, socials.ts, years-index.ts, years/, venues/
  content/                 pages/ (15+ MDX), blog/ (posts + authors.yml)
  public/                  static assets (sponsor logos, team photos) overlaid onto the site root
  theme/                   perth.theme.ts + perth-light.theme.ts + index.ts
  routes/                  routes only we have: the retired mobile app's endpoints
  wrangler/                local.jsonc, staging.jsonc, production.jsonc
  e2e/                     settings.ts (suite dates) + __screenshots__/ (visual baselines)
```

`core/` is the git subtree from ddd-core. Edit it here when a change suits any conference, then take it upstream with
`/core-push`. `pnpm core:status` shows what hasn't gone up yet.

## Where this fork diverges from core

Two things exist here that core doesn't have yet. Both are worth knowing about before you go looking for them
upstream and find nothing:

- **`conference/public/`** — fork-owned static assets, declared via `content.publicDir` in the build manifest. The
  `conference-public` vite plugin overlays them onto the site root in dev and copies them into `build/client` on
  build, so `conference/public/images/sponsors/x.svg` serves at `/images/sponsors/x.svg`. On a name collision with
  core's own `website/public/`, the conference file wins.

    `publicDir` is optional in the type, and `ddd-core`'s own `ConferenceBuildManifest` documentation doesn't mention
    it — if you're reading core's copy of this doc, that field is simply absent there.

- **DDD Perth's mobile app.** Retired, but installed copies still call our endpoints. See [Mobile app](#mobile-app) below.

## Mobile app

The app is retired: no updates since 2026, and the website no longer links to the stores. The copies already on
people's phones still poll `/app-config`, `/app-content/*`, `/app-announcements` and `/app-agenda-*`, so those have to
keep answering. Core has no mobile app support, so they live in `conference/routes/`. **Don't delete them**, or change
the shape of what they return: the installed builds can't be updated.

To tell those users something, post an App Announcement in `/admin/settings`. The installed builds already show those.
There's one current message per year, so a standing retirement notice and an on-the-day update compete for it.

## Fork-content extension points

The runtime manifest has two opt-in slots for fork-owned MDX rendered by core components:

- `homepage.heroBlurbSlug` — MDX shown in the home-page hero. Without this slug, the hero renders a one-line
  fallback from `manifest.public.description`. This fork uses `_home-hero`.
- `homepage.acknowledgementSlug` — MDX rendered as the footer Country acknowledgement. Without this slug, the
  section doesn't render — appropriate for forks in regions without Country acknowledgement conventions. This fork
  uses `_acknowledgement`.

Slugs starting with `_` are excluded from the sitemap and the catchall route (they're fragments embedded in other
pages, not navigable pages).

When a new per-fork extension point is needed: add an optional manifest field in
`core/libs/conference-config/src/manifest.ts`, have the core component check + branch on it, and ship an `.mdx` in
`conference/content/pages/` if the fork wants the content. Avoid baking conference-specific strings into
components.

## Wrangler

Three jsonc files live in `conference/wrangler/`. All paths inside are relative to the wrangler file's location
(e.g. `main: "../../core/website/workers/app.ts"`). The deploy and D1 scripts pick the
file for each environment.

D1 database names are duplicated between the wrangler files and `build-manifest.ts` `deployment.d1DatabaseName`.
The duplication is intentional — wrangler needs the names statically in JSON, and the D1 migration scripts read
them from the manifest. **If you edit one by hand, change both.**

## Skills

Three skills live in `.claude/skills/`:

- `/new-conference` — scaffolds a new sibling fork repo with `core/` as a git subtree.
- `/core-pull` — pulls latest ddd-core into this fork via `git subtree pull` and verifies the build.
- `/core-push` — upstreams a change made in this fork's `core/` back into ddd-core as a curated PR.

`/core-push` and `/core-pull` are a pair: work is built in a fork, pushed up, then pulled down by the other forks.

The skills are **authored in ddd-core** and travel down with the subtree as `core/.claude/skills/`. Claude Code
only reads `.claude/skills/` at the repo root, so each one there is a symlink into `core/.claude/skills/`, and a pull
updates the skills in effect. Edit them upstream, not here: an edit through the link is an edit inside `core/`.

See each skill's `SKILL.md` for the full workflow.
