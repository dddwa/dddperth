# Architecture

The codebase is split into two layers: **ddd-core** (shared app, build tooling, types, and a working reference conference) and a **fork** (the actual conference — content, theme, year configs, wrangler bindings). Each layer lives in its own git repo. Forks embed core as a git subtree under `core/`.

This repo (`ddd-core`) is the shared upstream. Forks like `dddperth`, and any future siblings (e.g. a hypothetical `dddadelaide`) embed it via `git subtree`.

## Layout

```
ddd-core/                    ← shared layer (its own repo)
  website/                   React Router + Cloudflare Worker app
    app/                     components, routes, lib, services
    workers/                 worker entry
    themes/                  base.theme.ts (token contract), theme-builder
    app/theme/               token primitives (colors, durations, shadows, recipes)
    migrations/              D1 schema
    vite-plugins/            mdx-bundles, etc.
    scripts/                 conference-dir (finds the conference layer), deploy + D1 helpers
    panda.config.ts          reads theme via @conference/theme
    vite.config.ts           reads content paths + wrangler config via @conference/build-manifest
    tsconfig.json            defines @conference/* path aliases
  libs/conference-config/    shared manifest types and Temporal constructors
    src/types.ts             ConferenceYear, Sponsor, ConferenceVenue, ...
    src/manifest.ts          ConferenceManifest (runtime) + ConferenceBuildManifest (build)
    src/sessionize-schema.ts Zod schemas
  conference-stub/           "DevConf Example" — working sample conference
    manifest.ts, build-manifest.ts
    brand/                   placeholder logo + hero marks
    config/                  public, socials, years/{2024,2025,2026}, venues
    content/                 pages/, blog/
    theme/                   example.theme.ts + example-light.theme.ts + index.ts
    wrangler/                local + staging + production with placeholder IDs
    e2e/                     the suites' dates, and visual baselines in this theme

<fork>/                      ← per-conference repo (e.g. dddperth/, dddadelaide/)
  core/                      git subtree from ddd-core; every edit here goes upstream
  conference/                this fork's content + config
    manifest.ts              runtime manifest: public, socials, brand, conferences
    build-manifest.ts        build manifest: theme refs, content paths, brand assets, deployment names
    brand/                   logo + three hero marks (SVG), referenced by build-manifest brandAssets
    config/                  public.ts, socials.ts, years-index.ts, years/, venues/
    content/                 pages/ (15+ MDX), blog/ (posts + authors.yml)
    routes/                  optional fork-only routes, flat-routes naming (see below)
    theme/                   <slug>.theme.ts + <slug>-light.theme.ts + index.ts
    wrangler/                local.jsonc, staging.jsonc, production.jsonc
    e2e/                     settings.ts (dates) + __screenshots__/ (visual baselines)
  package.json               the same script names as core's, plus the fork's own
  pnpm-workspace.yaml        core, core/website, core/libs/*, conference
  eslint.config.mjs          re-exports core/eslint.config.mjs
  AGENTS.md                  imports core/AGENTS.md, then adds what's specific to the fork
  .claude/skills/            symlinks into core/.claude/skills/
```

## The two-purposes of `conference-stub/`

`conference-stub/` lives in `ddd-core` and serves two jobs:

1. **Makes core runnable on its own.** A contributor cloning `ddd-core` can `pnpm i && pnpm dev` and get DevConf Example. No fork required.
2. **Seed for new forks.** `/new-conference` copies this folder as the starting point for a new fork's `/conference/`, then runs a substitution pass for name, domain, slug, etc.

Because it's the seed, any change to the manifest contract, theme shape, or wrangler shape flows through to every new fork automatically — no parallel `templates/` folder to keep in sync.

## How core finds the conference

App code reads everything fork-specific through the `@conference/*` alias in `website/tsconfig.json`:

| Alias | Resolves to | Contents |
|---|---|---|
| `@conference/manifest` | `<conference>/manifest.ts` | Runtime manifest. Importable from anywhere — server, client, components. |
| `@conference/build-manifest` | `<conference>/build-manifest.ts` | Build manifest. Importable from `vite.config.ts`, `panda.config.ts`, build scripts. Has Node-only fields. |
| `@conference/theme` | `<conference>/theme/index.ts` | Theme barrel. Imported by `panda.config.ts`. Separated from `build-manifest` because Panda CJS-bundles `panda.config.ts` and that strips `import.meta`. |

The alias lists two locations: a fork's `/conference/`, then `conference-stub/`. The fork's wins when it exists. Node code that runs before aliases apply (`vite.config.ts`, `vitest.config.ts`, `app/routes.ts`, `playwright.config.ts`, the scripts) asks `website/scripts/conference-dir.ts`, which checks the same two in the same order.

So **no file in core is edited to suit a layout**, and a fork's `core/` can be byte-identical to this repo. `scripts/core-status.mjs` relies on that: any difference it reports is unsynced work, not setup.

Content is deliberately *not* reached through an alias. Pages, posts and the blog authors YAML all come from the build manifest's `content.*` paths via the mdx-bundles Vite plugin (`virtual:mdx-bundles`, `virtual:blog-authors`), so one place decides where content lives — which is what lets the e2e suites swap in fixture blog content (see `vite.config.ts`).

## Manifest contract

The split between **runtime** and **build** manifest matters:

- `ConferenceManifest` (runtime) — what the app needs at request time: name, socials, brand info, year configs. No Node imports. Safe in the client bundle.
- `ConferenceBuildManifest` (build) — extends runtime with `content.{pagesDir,blogDir,blogAuthorsFile}` (computed with `path.resolve(import.meta.dirname, ...)`), `theme.{currentTheme,currentLightTheme}` (Panda CSS types), and `deployment.{workerName,d1DatabaseName,webUrl}` (per-env names). Only ever imported by build-time code.

Mixing the two ships `path.resolve` calls into the browser bundle, which fails at runtime under workerd. The type system enforces the split.

## Wrangler

Three jsonc files live in `conference/wrangler/`. All paths inside are relative to the wrangler file's location (e.g. `main: "../../core/website/workers/app.ts"` from a fork; `"../../website/workers/app.ts"` in `ddd-core` standalone since there's no `core/` prefix). The deploy and D1 scripts pick the file for each environment.

D1 database names are duplicated between the wrangler files and `build-manifest.ts` `deployment.d1DatabaseName`. The duplication is intentional — wrangler needs the names statically in JSON, and the D1 migration scripts read them from the manifest. The `new-conference` skill keeps both in sync; if you edit by hand, change both.

## What lives where, decision tree

| Question | Where it goes |
|---|---|
| New React component used by all conferences | `core/website/app/components/` |
| New route used by all conferences | `core/website/app/routes/` |
| New route for one conference only | `conference/routes/` (same flat-routes naming, registered after core's by `core/website/app/routes.ts`) |
| New conference year's data | `conference/config/years/YYYY.ts` |
| Brand colour change | `conference/theme/<slug>.theme.ts` (and `-light`) |
| Content of an existing page (about, faq, etc.) | `conference/content/pages/*.mdx` |
| New page added for one conference only | `conference/content/pages/<slug>.mdx` (auto-discovered by mdx-bundles) |
| Hero blurb on the homepage | `conference/content/pages/_home-hero.mdx`, referenced by `manifest.homepage.heroBlurbSlug` |
| Country / land acknowledgement | `conference/content/pages/_acknowledgement.mdx`, referenced by `manifest.homepage.acknowledgementSlug` |
| A fork's mobile app (download page, the endpoints it polls) | `conference/routes/`. Core has no mobile-app support |
| New manifest field | `core/libs/conference-config/src/manifest.ts` (interface) + every fork's `conference/manifest.ts` (value) |
| D1 migration | `core/website/migrations/` (schema is core; data is per-fork at runtime) |
| Dates and baselines for the e2e and visual suites | `conference/e2e/` |
| Sessionize/Tito secret | env var (set per environment via `wrangler secret put`) |

### Fork-content extension points

The runtime manifest has two opt-in slots for fork-owned MDX rendered by core components:

- `homepage.heroBlurbSlug` — MDX shown in the home-page hero. Without this slug, the hero renders a one-line fallback from `manifest.public.description`.
- `homepage.acknowledgementSlug` — MDX rendered as the footer Country acknowledgement. Without this slug, the section doesn't render — appropriate for forks in regions without Country acknowledgement conventions.

Slugs starting with `_` are excluded from the sitemap and the catchall route (they're fragments embedded in other pages, not navigable pages).

### Fork-owned routes

`core/website/app/routes.ts` also registers `conference/routes/`, if the folder exists. Files there follow the same flat-routes naming as `core/website/app/routes/`. It's for endpoints only one conference has, so their code never has to live in core. DDD Perth's mobile-app API is the example: only its installed app calls those endpoints, so DDD Perth serves them itself.

A fork route reaches core code by relative path (`../../core/website/app/...`), as fork themes already do for `theme-builder.ts`. Path aliases like `~/` belong to the website's tsconfig and don't apply to files under `conference/`. A route's name can shadow a core route, so check `core/website/app/routes/` before naming one.

When a new per-fork extension point is needed, the same pattern applies: add an optional manifest field in `core/libs/conference-config/src/manifest.ts`, have the core component check + branch on it, ship an `.mdx` in `conference/content/pages/` if the fork wants the content. Avoid baking conference-specific strings into components.

## Scripts

- `core/website/scripts/conference-dir.ts` — finds the conference layer in either layout.
- `core/scripts/core-status.mjs` — what a fork has that core doesn't, and the reverse. `pnpm core:status` from a fork.
- `core/scripts/visual-regression.mjs` — `pnpm vr`.
- `core/website/scripts/prepare-deploy-config.mjs` — runs before `wrangler deploy` to merge env-specific vars from `conference/wrangler/<env>.jsonc` into the built worker config.
- `core/website/scripts/manifest-d1-migrate.mjs` — reads D1 database name for the chosen env from `conference/manifest.ts` and shells out to `wrangler d1 migrations apply`. Lets `pnpm d1-migrate-{local,staging,production}` work without hard-coding conference names in core.

## Skills

Three skills automate the lifecycle:

- `/new-conference` (in `.claude/skills/new-conference/`) — scaffolds a fork repo with `core/` as a git subtree. Copies `conference-stub/` as the seed for the fork's `/conference/`, then runs a substitution pass. No separate templates folder.
- `/core-push` (in `.claude/skills/core-push/`) — takes a change made in a fork's `core/` upstream as a PR.
- `/core-pull` (in `.claude/skills/core-pull/`) — pulls latest ddd-core into a fork via `git subtree pull` and verifies the build.

A feature is usually built in a fork, where it can run against real content. Once it merges there, `/core-push` takes it upstream, and the other forks get it with `/core-pull`. Push soon after merging: when both sides change the same file, whoever pulls next has to untangle it.

One-off steps for forks that predate a structural change are in `UPGRADING.md`.

See each skill's `SKILL.md` for the full workflow.
