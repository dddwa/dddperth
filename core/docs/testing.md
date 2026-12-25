# Testing and accessibility

Paths are relative to ddd-core's root. "The conference layer" is `conference/` in a fork and `conference-stub/` here.

| Suite | Command | Runs |
|---|---|---|
| Unit | `pnpm test` | Vitest, after a production build that some tests read |
| E2E | `pnpm e2e` | Playwright on Chromium, dark and light themes: axe, focus-visible, SEO, date states, voting |
| Visual | `pnpm vr` | Playwright in Docker: 3 engines x 3 widths against committed baselines |

`pnpm start` uses port 3800, e2e 3801 and visual 3802, and no suite attaches to a server it didn't start. E2E and visual can't run at the same time by default, because both start the Sessionize fixture server on 3899. Set `SESSIONIZE_FIXTURE_PORT` (and `E2E_PORT`) for one of them to run both.

## Isolation from local dev

The suites use the conference layer's `wrangler/e2e/e2e.jsonc`. The Cloudflare Vite plugin reads `.dev.vars` from beside the active config, so the suites get their own generated file and never touch yours. `e2e/start-dev-server.mjs` writes it before Vite boots, because the plugin reads it only at boot and Playwright starts `webServer` before `globalSetup`.

The local D1 database is the one thing shared with `pnpm start`, so `pnpm d1-migrate-local` covers both.

## Everything that moves on its own is pinned

**Routes** (`website/e2e/routes.ts`) use a past year (`/agenda/2025`), never the current one, which changes as dates pass. Add one route per template: a second year of the same template catches nothing new. The list is shared by the axe and visual suites.

**The clock** is set by the `__devDateOverride` cookie, so each browser context can hold its own date. Two guards keep it out of real use: a production-mode check Vite folds away at build time, and `E2E_DATE_OVERRIDE`, which only the test server sets. It bypasses admin auth, so `dev-date-override.test.ts` greps the built Worker for the cookie name. Keep that guard statically evaluable: a runtime `env` lookup would ship it.

**A conference's own dates and baselines** live in its `e2e/` folder: `settings.ts` and `__screenshots__/`. A state the conference doesn't configure is `undefined`, and its specs skip.

**Sessionize** is never contacted:

- A dev-only `fetch` interceptor in the Worker answers every `sessionize.com` request from fixtures. It matches on hostname because past years hardcode their URLs, so per-year overrides alone let real requests through.
- `SESSIONIZE_<YEAR>_*` is also set, because the voting loader checks its endpoint is configured before fetching.
- MSW can't do this. The Worker runs in `workerd`, a separate process with no Node to patch.

The fixtures are one typed model (`e2e/fixtures/sessionize/model.ts`), projected into Sessionize's three views. Edit the model and every view follows. People and talks are synthetic, and a unit test checks no real names come back.

**Sponsors on `/`** come from `e2e/fixtures/sponsors.ts`, since `/` renders the current conference and would otherwise change with every signing. Real sponsor content is covered by `/sponsors/<past year>`. Fixture logos are inline `data:` URIs, because anything under `public/` ships.

**The blog** comes from `e2e/fixtures/blog/`, through `E2E_BLOG_FIXTURES`. A `vite build` with it set throws, so fixture posts can't ship.

**The "current conference" on its conference day** uses a synthetic year, `e2e/fixtures/conference-year.ts`.

## Accessibility checks

- **Lint:** `eslint-plugin-jsx-a11y-x`, plus a map from styled-system primitives (`Box`, `Flex`, ...) to native elements in `website/eslint.config.mjs`. An unmapped primitive is skipped silently.
- **axe:** WCAG 2.0, 2.1 and 2.2 A/AA on each route, in both themes. Contrast is computed, so passing in dark says nothing about light.
- **Structure:** one `<main>` and one `<h1>` per route, and skip links whose target can actually be reached at each width.
- **Focus:** tabs through real pages and asserts a visible outline or shadow, which axe barely covers.

When you fix a page's accessibility, check it's in the route list. If it's a key public route and isn't, add it. Known gaps are in `website/A11Y_BACKLOG.md`.

## Visual regression

```bash
pnpm vr                      # compare
pnpm vr --update-snapshots   # regenerate, then review the image diff like code
```

- **Always use the container**, which is why it's `pnpm vr` and not `pnpm e2e-visual`. macOS renders text with different fonts, so line wrapping moves and baselines made on the host fail CI by 3-20%.
- **The image tag in `pr.yml` must match `@playwright/test`.** `playwright-image-pin.test.ts` fails if they drift. After bumping Playwright, update the tag and regenerate.
- **The tolerance is a ratio** (2%), so tall captures hide more. Scope a route with `visualScope`; `/` stays full-page so the header and footer are covered somewhere. The header also has its own baseline, plus a sweep for horizontal overflow from 320 to 1600px in each state in `HEADER_DATE_STATES`.
- **A small change on `/` may not trip it.** Swapping the whole sponsor strip doesn't. Anything that must be caught needs its own scoped baseline or an assertion.
- **Prefer `visualScope` to masking.** A mask over the sponsor grid once turned most of `/agenda` into a blank rectangle that proved nothing.
- **A WebKit `page.goto` timeout is load, not a diff.** Read the error before regenerating.
- `/e2e-content-fixture` carries one external link on purpose, so the baselines cover the external-link arrow.
