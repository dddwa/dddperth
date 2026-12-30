# ddd-core

Shared core for the DDD-family conference websites. This repo contains the React Router + Cloudflare Worker app, shared types, and the build pipeline. It also ships a working sample conference (`conference-stub/`, "DevConf Example") so it builds and runs standalone.

Real conferences live in **fork repos** (e.g. `dddwa/dddperth`) that embed this repo as a `git subtree` under `core/` and provide their own `/conference/` directory with content, theme, year configs, and wrangler bindings. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full layout.

## Quick start (standalone)

```bash
corepack enable pnpm
pnpm i
pnpm d1-migrate-local
pnpm start
```

Open http://localhost:3800 — you should see DevConf Example.

[`docs/features.md`](./docs/features.md) lists what the site can do and how to switch each feature on.

## Creating a new conference fork

Use the bundled Claude Code skill:

```
/new-conference
```

It scaffolds a sibling repo, embeds ddd-core as a `git subtree` under `core/`, copies `conference-stub/` as the fork's starting `/conference/`, and runs a substitution pass for name, slug, domain, theme. See `.claude/skills/new-conference/SKILL.md` for the workflow.

## Moving changes between a fork and core

From inside a fork repo:

```
/core-pull    # bring latest ddd-core down into the fork's core/
/core-push    # send a change made in the fork's core/ up to ddd-core
```

`pnpm core:status` shows what's waiting in each direction.

A change is normally built in a fork (where it can be run against real content),
pushed upstream with `/core-push`, then picked up by every other fork with
`/core-pull`. See `.claude/skills/core-pull/SKILL.md` and
`.claude/skills/core-push/SKILL.md`.

## Stack

- **React Router v8** with SSR
- **Cloudflare Workers** for hosting
- **Cloudflare D1** (SQLite) for voting + auth
- **PandaCSS + Park UI** for styling
- **pnpm workspaces** for the monorepo
- **Vite** for dev + build
- **TypeScript** throughout

## Local environment variables

Create `conference-stub/wrangler/.dev.vars` for local development (`conference/wrangler/.dev.vars` in a fork). Minimum to boot:

```ini
SESSION_SECRET=local-dev-secret
WEB_URL=http://localhost:3800
```

The full list of recognised variables is the `CloudflareEnv` interface in `website/app/remix-app-load-context.ts`.

Admin login uses magic links. Locally, leave `RESEND_API_KEY` empty — the dev server prints the magic-link URL to the console instead of sending email. Add yourself to the `auth_allowlist` D1 table to log in:

```bash
pnpm wrangler d1 execute devconf-example-voting-local --local --command \
  "INSERT INTO auth_allowlist (email, name, added_at) VALUES ('you@example.com', 'You', unixepoch())"
```

(In a fork, the database name will match what the fork's `conference/wrangler/local.jsonc` declares.)

## Commands

```bash
pnpm start              # Dev server
pnpm build              # Production build
pnpm lint
pnpm typecheck
pnpm test               # Build, then unit tests
pnpm d1-migrate-local   # Apply D1 migrations locally
pnpm parkui add <name>  # Add a Park UI component
```

[`AGENTS.md`](./AGENTS.md) has the full list and the conventions, for people as much as for agents.

The generator downloads `@park-ui/cli@1.0.1` on demand; it is not installed with the workspace dependencies.

## License

MIT.
