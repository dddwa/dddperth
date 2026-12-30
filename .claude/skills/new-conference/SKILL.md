---
name: new-conference
description: Scaffold a new DDD-family conference website by forking ddd-core via git subtree. Use when the user wants to create a sister conference (e.g. "DDD Adelaide"), spin up a new fork of this codebase, or set up a new conference repo. Gathers conference details (name, slug, domain, colours, dates), creates a sibling repo, pulls /core/ as a git subtree, copies /conference-stub/ as the fork's /conference/ and runs a substitution pass, optionally seeds content from an existing site, and writes wrangler configs ready for Cloudflare deployment.
---

# new-conference

This skill scaffolds a new DDD-family conference website. The output is a sibling git repo next to ddd-core that uses ddd-core as a git subtree under `core/` and owns its conference-specific files under `/conference/`.

## Mental model

ddd-core (this repo, eventually) contains all the shared app, components, routes, and build tooling — plus `/conference-stub/` which is **the reference implementation of a `/conference/` folder**. The stub renders as "DevConf Example" — a fictional conference with real configuration, real MDX content, real theme, and real wrangler files. It exists so:

1. `pnpm build` works in ddd-core standalone (no fork required).
2. **This skill copies it** as the seed for a new fork rather than maintaining a parallel set of templates.

A fork's layout:

```
<slug>/                 e.g. dddadelaide/
  core/                 git subtree from ddd-core, unedited
  conference/           copied from core/conference-stub/, with substitutions
    manifest.ts         runtime manifest (public, socials, brand, years)
    build-manifest.ts   build-only manifest (theme refs, content paths, deployment)
    config/             public, socials, years/, venues/
    content/            pages/, blog/
    theme/              <slug>.theme.ts + <slug>-light.theme.ts + index.ts
    wrangler/           local.jsonc, staging.jsonc, production.jsonc
    e2e/                suite dates + visual baselines
  package.json          core's script names; eslint + typescript only
  pnpm-workspace.yaml   core, core/website, core/libs/*, conference
  eslint.config.mjs     re-exports core's
  .nvmrc                26
  .claude/skills/       core-pull, core-push, new-conference: symlinks into
                        core/.claude/skills/, so each pull updates them
  .github/workflows/    copied from core's pr.yml
  AGENTS.md             imports core/AGENTS.md, plus this conference's specifics
  FORK_GUIDE.md         manual TODOs (Cloudflare account, D1 IDs, etc.)
```

The workspace root is the **fork root**: `pnpm` runs from there. Nothing under `core/` is edited to make it fit. If something in core doesn't work for the new conference, fix it in ddd-core.

The skill does NOT publish anything, push to GitHub, deploy to Cloudflare, or run pnpm install in the new repo — those are the user's call.

## Prerequisites & known issues

- **Node 26 is required** (`website/package.json` `engines`). Configs and scripts import `.ts` files directly.
- **Hardcoded DDD-Perth branding still in core** (not yet fork-parameterised — flag these in FORK_GUIDE; the real fixes belong upstream in ddd-core):
  - **Logo wordmark and hero marks** *(fixed in current core)*. These used to live in `core/website/app/images/`, so a fork had to overwrite them inside `core/`. They now come from `brandAssets` in the fork's `build-manifest.ts` (`conference/brand/` in the stub). If working against an older core, the fork shows the "DDD PERTH" wordmark and Perth's coloured hero Ds.
  - **Hero venue** *(fixed in current core)*. The homepage hero used to hardcode "Optus Stadium, Perth"; it now renders `conferenceState.conference.venue.name`. If working against an older core, thread `venue` from `hero.tsx` into `HomepageHeroPanel` (`hero-panel.tsx`).
  - Minor: `_layout.tsx` meta keywords mention "DDD, Perth"; `app-config.ts` has a `DDD Perth <noreply@…>` fallback (overridden by the fork's manifest `noreplyEmail`).

## Workflow

### 1. Verify prerequisites

```bash
# Are we in or above a ddd-core checkout?
test -d core 2>/dev/null && PWD_INSIDE_FORK=1 || PWD_INSIDE_FORK=0
test -d website -a -d libs/conference-config -a -d conference-stub 2>/dev/null && PWD_IN_CORE=1 || PWD_IN_CORE=0

# Git available + configured
git --version
git config user.name
git config user.email
```

If neither check passes, ask the user to navigate to the ddd-core checkout (or to its parent directory) before continuing.

### 2. Gather inputs

Use `AskUserQuestion` to collect:

- **Conference name** — display name, e.g. "DDD Adelaide"
- **Slug** — lowercase, no spaces, used as repo name, e.g. "dddadelaide"
- **Domain** — e.g. "dddadelaide.com" (no scheme)
- **Timezone** — IANA, e.g. "Australia/Adelaide"
- **GitHub org** — where the fork repo will live, e.g. "ddd-adelaide"
- **Legal entity** — for footer copyright, e.g. "DDD Adelaide Inc."
- **First year to scaffold** — e.g. 2026
- **Brand colours** — primary, secondary, accent (hex). Optional — leave blank to keep DevConf Example's teal/slate, which the user edits later.
- **Country acknowledgement?** — bool. If yes, the manifest sets `homepage.acknowledgementSlug` to `'_acknowledgement'` and leaves the placeholder MDX for the user to edit. If no, the slug stays unset and the section doesn't render.
- **Existing site URL (optional)** — if provided, fetch + parse to seed content pages.

Save answers to local variables.

### 3. Create the fork directory

```bash
FORK_DIR="../${slug}"
test -e "$FORK_DIR" && { echo "$FORK_DIR exists — choose another slug or remove it"; exit 1; }
mkdir -p "$FORK_DIR"
cd "$FORK_DIR"
git init -b main
```

### 4. Add ddd-core as a git subtree

If the user has ddd-core checked out at a sibling path, use it as a local subtree source. Otherwise use the GitHub URL.

```bash
# Resolve ddd-core source: prefer local checkout if it exists
if [ -d "../ddd-core/.git" ]; then
  DDD_CORE_SOURCE="$(realpath ../ddd-core)"
elif [ -d "../dddperth/.git" ]; then
  DDD_CORE_SOURCE="$(realpath ../dddperth)"
else
  DDD_CORE_SOURCE="<ask user for ddd-core GitHub URL>"
fi

git subtree add --prefix=core "$DDD_CORE_SOURCE" main --squash
git remote add ddd-core "$DDD_CORE_SOURCE"  # save for /core-pull
```

### 5. Seed /conference/ from the stub

The single source of truth for "what a fork's /conference/ folder looks like" is `core/conference-stub/`. Copy it wholesale, then substitute placeholder strings.

```bash
cp -R core/conference-stub conference

# Substitute identity strings. Use `LC_ALL=C sed -i ''` for BSD sed
# compatibility on macOS.
find conference -type f \( -name '*.ts' -o -name '*.mdx' -o -name '*.md' -o -name '*.json' -o -name '*.jsonc' -o -name '*.yml' \) -print0 | \
    xargs -0 sed -i '' \
        -e "s/DevConf Example Inc\\./${LEGAL_NAME}/g" \
        -e "s/DevConf Example/${NAME}/g" \
        -e "s/devconf-example/${SLUG}/g" \
        -e "s/example\\.test/${DOMAIN}/g" \
        -e "s/Etc\\/UTC/${TIMEZONE}/g"

# Theme files reference the stub's variable names — rename them too.
# `example.theme.ts` -> `<slug>.theme.ts`, exported `exampleTheme` -> `<themeName>Theme`.
mv conference/theme/example.theme.ts "conference/theme/${SLUG}.theme.ts"
mv conference/theme/example-light.theme.ts "conference/theme/${SLUG}-light.theme.ts"
sed -i '' \
    -e "s/exampleTheme/${THEME_NAME}Theme/g" \
    -e "s/exampleLightTheme/${THEME_NAME}LightTheme/g" \
    -e "s/example\\.theme/${SLUG}.theme/g" \
    -e "s/example-light\\.theme/${SLUG}-light.theme/g" \
    conference/theme/*.ts conference/build-manifest.ts

# The theme files import `defineTheme` via a relative path that assumes the
# standalone layout (website/ at the repo root). In a fork, website/ lives
# under core/, so repoint it one level deeper.
sed -i '' \
    -e "s|\\.\\./\\.\\./website/themes/theme-builder|../../core/website/themes/theme-builder|g" \
    "conference/theme/${SLUG}.theme.ts" "conference/theme/${SLUG}-light.theme.ts"

# The wrangler configs reference the worker entry, migrations, and assets
# relative to their own location. Standalone they point at ../../website/;
# in a fork that resolves to a non-existent fork-root website/, so repoint
# them at ../../core/website/.
sed -i '' \
    -e "s|\\.\\./\\.\\./website/|../../core/website/|g" \
    conference/wrangler/local.jsonc conference/wrangler/staging.jsonc conference/wrangler/production.jsonc
sed -i '' \
    -e "s|\\.\\./\\.\\./\\.\\./website/|../../../core/website/|g" \
    conference/wrangler/e2e/e2e.jsonc

# The stub's visual baselines show the stub's theme. FORK_GUIDE says when to
# generate this conference's own.
rm -r conference/e2e/__screenshots__
```

Then apply user choices:

- **Brand colours**: if the user gave hex values, sed-replace `#14b8a6` (teal primary), `#475569` (slate secondary), `#f59e0b` (amber accent) in both theme files with their values. Note this only moves the three *base* tokens — the derived shades (lighter/darker teals, the light-theme accent) stay on the stub ramp, so the FORK_GUIDE should flag theme refinement. If blank, keep teal/slate.
- **Country acknowledgement**: the stub manifest leaves `acknowledgementSlug` as a prose comment (there's no commented-out line to uncomment). If yes, **add** `acknowledgementSlug: '_acknowledgement',` to the `homepage` object in `conference/manifest.ts`, and rewrite `conference/content/pages/_acknowledgement.mdx` — for AU/NZ, write an actual draft acknowledgement (naming the relevant Traditional Custodians) and add a note for the committee to finalise it. If no, delete `_acknowledgement.mdx`.
- **Year**: the stub ships `2024.ts` (past), `2025.ts` (fully-detailed), and `2026.ts` (future skeleton). Build the first real year from the detailed `2025.ts`: **delete `2024.ts` and `2026.ts` first** (so there's no name collision if `${FIRST_YEAR}` is 2026), then rename `2025.ts` → `${FIRST_YEAR}.ts`. Inside it, bump every date literal's year to `${FIRST_YEAR}` (the identity sed already swapped `Etc/UTC` → the conference timezone, so DST offsets come out right). Update `years-index.ts` to reference only the first year. **Venue**: the stub's `config/venues/example-convention-centre.ts` is a generic San Francisco placeholder — if you know the real venue, replace the file (name, address, lat/long, and export name) and update the year config's import; otherwise the FORK_GUIDE flags it.

- **Suite dates**: set `VISUAL_DATE`, `VISUAL_EXPECTED_DAYS_LEFT`, `HEADER_DATE_STATES` and the two window dates in `conference/e2e/settings.ts` to fit the year's config. The comments there say how to choose them.

### 6. Write the workspace files at fork root

Core finds `conference/` by itself, so there is nothing to change inside `core/`.

```bash
cp core/.npmrc core/.prettierrc core/.prettierignore core/.editorconfig core/.gitignore .
echo 26 > .nvmrc
echo "export { default } from './core/eslint.config.mjs'" > eslint.config.mjs

mkdir -p .claude/skills .github/workflows
for s in core-pull core-push new-conference; do
  ln -s "../../core/.claude/skills/$s" ".claude/skills/$s"
done
sed 's|website/playwright-report|core/website/playwright-report|' core/.github/workflows/pr.yml > .github/workflows/pr.yml
```

The skills are **symlinks, not copies**, so the pull that changes how pulls work also updates the instructions for the next one.

**`package.json`** — copy `core/package.json`, then:

- set `name` to the slug
- keep `packageManager` and the scripts, with `core/scripts/` in place of `scripts/`
- change `lint` and `typecheck` to `pnpm -r --filter '!ddd-core' run <name>`. `core` is a workspace package here, and without the filter its own `lint` script calls itself forever.
- add `"core:status": "node core/scripts/core-status.mjs"`
- cut `devDependencies` down to `eslint` and `typescript`, which `conference/` uses. Core's packages declare everything else.

**`pnpm-workspace.yaml`** — copy core's, and replace `packages`:

```yaml
packages:
  - 'core'
  - 'core/website'
  - 'core/libs/*'
  - 'conference'
```

**`AGENTS.md`** — this is the whole file until the conference has something of its own to say. Don't add a `CLAUDE.md`: Claude Code reads `AGENTS.md` only when there isn't one.

```markdown
# {{NAME}}

The {{NAME}} website. `core/` is shared with other conferences and embedded from ddd-core; `conference/` is ours.

Read `core/AGENTS.md` for commands and conventions. Paths in it are relative to `core/`.

@core/AGENTS.md

## Changing core/

Edit `core/` when the change would suit any conference. Everything else goes in `conference/`. An edit in `core/` isn't finished when it merges here: run `/core-push` so other conferences get it. `pnpm core:status` shows what's outstanding.

Never squash-merge a `/core-pull` PR. It destroys the marker the next pull starts from.
```

**`FORK_GUIDE.md`** — a checklist. Key items:
- `pnpm i`, then `pnpm d1-migrate-local` and `pnpm build`
- `pnpm vr --update-snapshots` once the theme and content are settled, to create this conference's visual baselines. CI's visual job fails until they exist
- Replace placeholder D1 database IDs in `conference/wrangler/{staging,production}.jsonc` after creating real Cloudflare D1 databases
- Replace the stub's placeholder `conference/brand/logo.svg` (header, footer and portal wordmark; `currentColor` fills follow the text colour) and the three `conference/brand/hero-mark-*.svg` parallax marks, then update the paths in `brandAssets` in `conference/build-manifest.ts` if you rename them
- Replace the stub's placeholder sponsor logos in `conference/public/images/sponsors/` (devconf-*) with your own, prefixed with your slug
- Replace the placeholder `conference/public/favicon.svg` and `conference/public/images/logo.png` — core references both by URL (favicon link, og:image meta)
- Confirm the first year's dates, Sessionize URL/endpoint IDs, and Tito account/event in `conference/config/years/${FIRST_YEAR}.ts`
- Theme refinement: the brand sed only moved the 3 base tokens — tune the derived shades and the light-theme accent in the theme files
- Update `conference/content/pages/team.mdx` (committee) and `contact.mdx` (real contact details); finalise `_acknowledgement.mdx` with the committee if you enabled it
- Set up Sessionize, Tito (or chosen ticketing), Cloudflare account, domain DNS
- Add a deploy workflow: see `core/docs/deploy.md`
- Run `/core-pull` periodically

### 7. Check it works

Only if the user wants it now (it installs dependencies): `pnpm i && pnpm build && pnpm lint && pnpm typecheck`.

### 8. Initial commit + report

```bash
git add -A
git commit -m "Initial scaffold from new-conference skill"
```

Then print a summary:
- Path to the new fork
- Next steps: `cd ${FORK_DIR}`, then `pnpm i && pnpm d1-migrate-local && pnpm start`
- Link to FORK_GUIDE.md for the manual TODOs

## Restructuring an existing repo in place

Sometimes the fork repo already exists as a *flat* ddd-core clone — e.g. someone created `github.com/<org>/<slug>`, pushed ddd-core's contents to it, and added an `upstream` remote pointing at ddd-core (so it has `website/`, `libs/`, `conference-stub/` at the root, not the `core/` + `conference/` shape). You can't `git init` a fresh sibling (step 3) over it — restructure in place:

1. **Confirm it's safe to flatten.** `git fetch upstream && git diff --stat upstream/main HEAD` — if HEAD matches `upstream/main`, the root content is just ddd-core and nothing fork-specific is lost. If it differs, the repo has local commits; upstream or reconcile them first.
2. **Tag a restore point:** `git tag pre-fork-restructure`.
3. **Add the `ddd-core` remote** for `/core-pull`: `git remote add ddd-core <url>` (or reuse the existing `upstream`, which already points at ddd-core — subtree tracks by commit, not remote name).
4. **Remove the flat ddd-core source from the root**, keeping `.git` and any fork-owned files, then commit.
5. **Embed core as a subtree:** `git subtree add --prefix=core upstream main --squash`. Because HEAD == upstream/main, `core/` ends up byte-identical to what was at the root.
6. Follow steps 5–8 as normal.

Removing root source then re-adding it under `core/` is destructive — always tag first and confirm `git diff --stat upstream/main HEAD` is empty before deleting.

## Scraping an existing site (optional)

If the user provides an existing site URL, fetch standard page paths via `WebFetch` and overwrite the matching stub MDX files:

```
GET https://<source>/about          → conference/content/pages/about.mdx
GET https://<source>/code-of-conduct → conference/content/pages/code-of-conduct.mdx
GET https://<source>/faq            → conference/content/pages/faq.mdx
GET https://<source>/contact        → conference/content/pages/contact.mdx
GET https://<source>/venue          → conference/content/pages/venue.mdx
GET https://<source>/sponsorship    → conference/content/pages/sponsorship.mdx
... etc
```

For each successful fetch, ask `WebFetch` to extract the main page content as Markdown, preserving headings and lists. Overwrite the stub MDX file with the new body, keeping the standard frontmatter (`title`, `summary`). Pages that 404 stay as the substituted-stub version.

**Don't scrape sponsor logos, team photos, or the agenda** — those are visual/structured data that the user needs to curate.

## After scaffolding

The skill ends with a clear next-steps message. The user (not the skill) does:

1. `cd <fork>` (the skill leaves them in the new dir)
2. Ensure **Node 26** is active (`nvm use` reads the `.nvmrc`)
3. `pnpm i`
4. `pnpm d1-migrate-local`
5. `pnpm start`
6. Create the GitHub repo + first push
7. Provision a Cloudflare D1 database, paste the IDs into `conference/wrangler/{staging,production}.jsonc`
8. Buy the domain + point DNS at Cloudflare
9. Walk the FORK_GUIDE.md checklist for sponsorship logos, team bios, blog posts, etc.

## What the skill must NOT do

- Push to GitHub (the user owns the remote)
- Provision Cloudflare resources (the user has the account)
- Run `pnpm i` in the new repo (the user may want to inspect first)
- Touch ddd-core's git history (additive only)
- Overwrite an existing fork directory (refuse with a clear message)
- Run `wrangler deploy` (deploy is gated on D1 IDs the user must paste)

## Why no /templates/ folder

Earlier versions of this skill maintained a parallel `templates/` folder with `.tpl` files that mirrored the stub. That was duplication: any change to the manifest contract, theme shape, or wrangler config had to happen in two places.

The single-source-of-truth pattern is: **`core/conference-stub/` IS the template**. It's a working conference (`ddd-core` standalone runs it via `pnpm start`), and this skill copies it. If you find yourself adding a templates folder back, ask whether the change belongs in the stub instead.
