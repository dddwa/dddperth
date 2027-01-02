# Upgrading a fork

One-off steps for forks that predate a structural change in core. `/core-pull` sends you here when a pull crosses one. Newest first.

## Stricter visual tests (December 2026)

Run `pnpm vr --update-snapshots=all`, review the images, and commit them. The suite now fails on more than 5 changed pixels, where it used to allow 2% of the page, so older baselines may hide changes that are already live.

## ESLint to oxlint, TypeScript 7 (December 2026)

From the fork's root:

1. **`package.json` scripts:** set `lint` to `node core/scripts/lint.mjs` and `format` to `core/node_modules/.bin/oxfmt -c core/.oxfmtrc.json conference`. Core supplies both tools and their config.
2. **`package.json` dependencies:** remove `eslint` and `prettier`, and set `typescript` to core's version.
3. **`conference/package.json`:** remove the `lint` script.
4. **Delete** `eslint.config.mjs`, `.prettierrc` and `.prettierignore`. Copy `core/.oxfmtrc.json` to the root so editors pick it up.

`eslint-disable` comments still work, but new ones should say `oxlint-disable`.

## Playwright 1.66 and pnpm 12.31 (December 2026)

1. **`.github/workflows/pr.yml`:** change the `visual-regression` image to `mcr.microsoft.com/playwright:v1.66.1-noble`.
2. **Root `package.json`:** set `packageManager` to core's. Change it in `mise.toml` too, if you have one.
3. **WebKit baselines:** regenerate them with `pnpm vr --project visual-webkit-mobile --project visual-webkit-tablet --project visual-webkit-desktop --update-snapshots=all`. The new WebKit on Linux recognises `ui-sans-serif` and `system-ui`, so text falls back to a different font. Safari on Apple devices already did. The Chromium and Firefox baselines should still match.

## Nx removed, core made layout-agnostic (December 2026)

Every `pnpm nx <target> website` is now `pnpm <target>`. Forks no longer edit anything under `core/` to make it fit. After pulling, from the fork's root:

1. **Take core's version of the files forks used to edit**, unless you have a real change in them to push up: `core/website/{tsconfig.json,vite.config.ts,vitest.config.ts,playwright.config.ts}`. Delete `core/website/project.json` and `nx.json` if they survived.
2. **Move the visual baselines:** `git mv core/website/e2e/__screenshots__ conference/e2e/__screenshots__`. If the pull conflicts on them, keep yours in `conference/e2e/` and core's in `core/conference-stub/e2e/`.
3. **Move your suite dates** out of `core/website/e2e/routes.ts` into `conference/e2e/settings.ts`, copied from the stub's. Then take core's `routes.ts`.
4. **Delete** `nx.json`, `.nxignore`, `.gitattributes` (its rules covered `nx.json` and the stub, which now merges normally), `tsconfig.base.json`, your copy of `scripts/visual-regression.mjs`, and any Nx agent skills or MCP entries.
5. **`pnpm-workspace.yaml`:** add `core` to `packages`. Core now declares all of its own tooling, so remove the copies from your root `package.json`. Keep only `eslint`, `typescript` and whatever your own scripts use.
6. **`package.json` scripts:** copy them from core's, with `core/scripts/` in place of `scripts/`, `--filter '!ddd-core'` on `lint` and `typecheck`, and `"core:status": "node core/scripts/core-status.mjs"`.
7. **`eslint.config.mjs`:** `export { default } from './core/eslint.config.mjs'`.
8. **`conference/package.json`:** add the stub's `lint` and `typecheck` scripts. `conference/tsconfig.json`: drop `extends`.
9. **Workflows:** replace the Nx commands.
10. **Agent instructions:** rename `CLAUDE.md` to `AGENTS.md` and import `@core/AGENTS.md`. Claude Code reads `AGENTS.md` by itself (2.1.277 or later), but only when there's no `CLAUDE.md`.

## Luxon to Temporal (October 2026)

You need this if a build says `DateTime` is not assignable to `Temporal.ZonedDateTime`. Read `docs/date-time.md`, then port `conference/config/` the way `conference-stub/config/` does it:

- Add `conference/config/dates.ts`, copied from the stub's. It exports `conferenceTime`, bound to your timezone.
- Write each date as a getter: `get conferenceDate() { return conferenceTime('2026-10-17T08:00:00') }`. Luxon's `.minus`/`.plus` become `.subtract`/`.add`.
- **Don't build them eagerly.** `conferenceDate: conferenceTime(...)` typechecks, but the dev server dies with `Call initializeTemporal() before using conference dates`.
- Drop `luxon` and `@types/luxon` once nothing imports them.

## Skills copied rather than linked (October 2026)

`.claude/skills/{core-pull,core-push,new-conference}` should be symlinks into `core/.claude/skills/`. A plain directory is a copy that stopped updating. Upstream any edits you made to it, then replace it with a link.
