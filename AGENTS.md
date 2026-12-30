# ddd-core

The shared app behind every DDD-family conference website: a React Router v8 app with SSR on Cloudflare Workers, D1 (SQLite) for data, PandaCSS + Park UI for styling. pnpm workspace, TypeScript, ESM, Node 26.

Real conferences live in **fork repos** (`dddwa/dddperth`) that embed this repo as a `git subtree` at `core/`. `conference-stub/` ("DevConf Example") stands in for a fork's `conference/` so this repo runs on its own, and seeds new forks.

This file is also loaded inside forks. Paths here are relative to this repo's root, so in a fork they sit under `core/`, and "the conference layer" means `conference/` in a fork and `conference-stub/` here.

## Commands

The same names work here and at the root of any fork.

```bash
pnpm i && pnpm d1-migrate-local   # first-time setup
pnpm start                        # dev server, http://localhost:3800
pnpm build
pnpm lint                         # oxlint, type-aware
pnpm typecheck                    # needs `pnpm run setup` (or a build) once first
pnpm test                         # builds, then runs the unit tests
pnpm test:unit <pattern>          # unit tests alone, against the last build
pnpm e2e                          # axe, focus, SEO and date-state suites
pnpm vr                           # visual regression, in Docker
pnpm run setup                    # regenerate panda, route and Worker types
pnpm wrangler <args>              # runs in website/, so -c paths are relative to it
pnpm parkui add <component>
```

`pnpm run setup` needs the `run`: bare `pnpm setup` is a pnpm built-in. `deploy-staging`, `deploy-production` and `d1-migrate-{staging,production}` act on live environments. CI normally runs them.

## Keeping core shared

1. **Nothing conference-specific goes in core**: no names, dates, places, logos or copy. A conference varies through its manifest, its MDX, its theme, or its own `routes/`. `ARCHITECTURE.md` has a table of where each kind of change goes.
2. **Nothing in core is edited to suit one layout.** Node code finds the conference layer through `website/scripts/conference-dir.ts`; app code uses `@conference/*`. If a fork has to change a file under `core/` to work, that's a bug here.
3. **The manifest, theme tokens and wrangler shape are contracts.** Adding a required field breaks every fork on its next pull, so make new fields optional, or say in the PR what each fork must add.
4. **Work moves both ways through the skills.** A change built in a fork comes up with `/core-push`. A change made here reaches forks with `/core-pull`. After merging a change here, say which forks need the pull.

## Where things are

- `website/app/` — routes (`routes/`, flat file-based, `_layout` prefixes), components, `lib/`, `services/`
- `website/workers/app.ts` — Worker entry
- `website/migrations/` — D1 schema. Numbered and append-only; forks share the sequence, so take the next number after *every* fork's latest
- `website/themes/` — `base.theme.ts` (the token contract) and `theme-builder.ts`
- `website/vite-plugins/` — compile the conference layer's MDX, public files and brand artwork into the build
- `libs/conference-config/` — manifest types and Temporal constructors (`@ddd/conference-config`)
- `conference-stub/` — the sample conference, including its e2e dates and visual baselines (`e2e/`)

Loaders and actions reach Cloudflare through the request context: `context.db`, `context.cloudflare.env`, `context.cloudflare.ctx`.

Brand SVGs that render as components come from `brandAssets` in the build manifest (`virtual:conference-brand`), not from `website/app/images/`, where a fork would have to overwrite them.

Local secrets go in the conference layer's `wrangler/.dev.vars`. It's gitignored, so a new worktree starts without one.

## Read before you touch

- What the site can do, and how each feature is switched on: `docs/features.md`. Update it when you add or remove a feature, or change what personal data one stores
- Dates, clocks, deadlines, date inputs, formatting, calendars, or tests that depend on time: `docs/date-time.md`
- Any UI, or anything under `website/e2e/`: `docs/testing.md`
- Deploys, secrets, environments: `docs/deploy.md`
- Adding a conference year: `docs/runbooks/new-year.md`
- Voting: `docs/voting.md`
- Competitions and surveys: `docs/hidden-forms.md`
- Admin access and the sponsor portal: `website/ADMIN_SETUP.md`, `website/SPONSOR_PORTAL_SETUP.md`

To see a date-gated feature (voting, CFP, tickets, agenda), use "Set Override" at `/admin/settings` rather than editing a year's dates. It only affects your own session.

## Accessibility

All UI must meet **WCAG 2.1 AA**, including hover and focus states. That covers existing code you touch, not only new code. Lint and `pnpm e2e` catch part of it; `docs/testing.md` says which part.

When you add a styled-system primitive that wraps a meaningful native element, add it to the `components` map in `.oxlintrc.json`. Without that, the a11y lint rules silently skip it.

## Styling

Recipes live in `website/app/theme/recipes`. Use `defineRecipe` in `panda.config.ts` rather than runtime `cva`, so recipes win cascade fights with utility props. A bare `1fr` grid track can't shrink below its content; use `minmax(0, 1fr)`.

- **Don't use `[…]` escape-hatch values** (`maxW="[720px]"`, `aspectRatio="[16/9]"`, `lineHeight="[1]"`). Use a token instead. preset-panda already ships most of what's needed: the spacing and size scales (`4`, `3xl`, `prose`), `aspectRatio="wide"`, `lineHeight="none"`, and the theme's semantic colours and borders (`border="subtle"` rather than `[1px solid token(colors.border.subtle)]`). Check `app/styled-system/tokens/` before deciding nothing fits.
- If nothing fits, add a token under `theme.extend.tokens` in `panda.config.ts`, with a comment saying why it exists. `sizes.dvh` and `sizes.dialog-max-h` are the model. Add it to `themes/base.theme.ts` only when forks need to vary it, because every addition there is a contract change for every fork.
- Why: an escape skips the token types, so nothing ties it to the scale or the theme. The same magic number then gets copied file to file (`[120px]` appears 8 times), and every copy drifts on its own. The ~120 escapes already in `app/` are legacy. Don't copy them, and replace one with a token when you're editing that line anyway.

## Links

**`AppLink` (`website/app/components/app-link.tsx`) is the only link component.** It takes a single `to` prop and picks its own element from the shape of that value at runtime:

- internal path (`/agenda`, `#section`) → React Router `<Link>`;
- external URL (`https://`, `//`) → `<a target="_blank" rel="noopener noreferrer">` plus an appended "(opens in a new tab)" hint and a visible `↗`;
- `mailto:`/`tel:` → plain `<a>`, same tab (the OS takes over, so no tab is opened to announce);
- `download` set → plain `<a>`, no hint, whatever the URL shape.

The branch lives in the component because almost every href is a *runtime* value (`sponsor.website`, `action.href`), so "is this external?" isn't answerable by reading the JSX. Three copies of that check had grown (`MdxLink`, `important-dates.tsx`, manual hint call sites) before this was consolidated; `MdxLink` no longer exists.

- **`unstyled` is a real decision, not a style nit.** `AppLink` applies the `navLink` recipe by default, which carries padding and sizing, and the callers that pass no variant rely on it. Links that were plain anchors before (MDX prose, CTAs, sponsor logos, important-dates) must pass `unstyled` or they gain nav-link padding and reflow the page. Both directions were caught by `pnpm vr`, not by review.
- **`aria-label` needs the hint folded into the label**, because it *replaces* element content when the accessible name is computed — an `srOnly` span inside a labelled icon link is silently dropped. `AppLink` handles this; call sites pass a plain label.
- **The separating space is a text node outside the hint span.** Accessible names concatenate each element's contribution with its own whitespace trimmed, so a space *inside* the span is dropped and the name comes out as `"Register as a Volunteer(opens in a new tab)"`. An NBSP doesn't survive either.
- **The visible `↗` is text links only** — WCAG 3.2.5 is about warning everyone, not only screen reader users. It is `aria-hidden` (the hint already says it in words), sized in `em` off `currentColor`, and `textDecoration="none"` so a prose link's underline doesn't run under it. Icon and logo links get the announcement but no glyph. Don't hand-type `↗` into link text.
- **`conference-stub/content/pages/e2e-content-fixture.mdx` carries one external link on purpose**, so the visual baselines cover the arrow. Without it the suite passed while rendering no external text link at all.
- Anchors that legitimately remain: skip links (`skip-to-content.tsx`), `.ics` and `?download=1` downloads.

## Search indexing

Helpers are in `website/app/lib/seo.ts`; `website/e2e/seo.spec.ts` covers them.

- Export `noIndexMeta` as a route's `meta` to keep it out of search. A child route's `meta` **replaces** its parent's, so adding any `meta` export to a public page silently drops its title and OG tags unless you spread them in.
- `noIndex: true` in MDX frontmatter keeps a content page out of both search and `sitemap.xml`.
- `robots.txt` and `noindex` work against each other: a crawler that may not fetch a page never sees its `noindex`. Keep `DISALLOWED_CRAWL_PATHS` to auth-gated trees and `/api/`, and leave pages people might link to (`/voting`, `/auth/login`) crawlable.
