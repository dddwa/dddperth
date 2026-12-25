# DDD Perth Website

The website for [DDD Perth](https://dddperth.com). `core/` is shared with other conferences and comes from [ddd-core](https://github.com/dddwa/ddd-core); `conference/` is our content, theme and config. [`AGENTS.md`](./AGENTS.md) says how the two stay in sync, and [`ARCHITECTURE.md`](./ARCHITECTURE.md) goes deeper.

## Quick Start

```bash
# Install the repository's Node and pnpm versions
mise install

# Install dependencies
pnpm i

# Apply D1 database migrations (first time only)
pnpm d1-migrate-local

# Start development server
pnpm start
```

URL: http://localhost:3800

## Architecture

- **Cloudflare Workers** - Serverless hosting
- **Cloudflare D1** - SQLite database for voting
- **React Router v8** - Full-stack React framework with SSR
- **PandaCSS + Park UI** - Styling system
- **Vite** - Development server and build tool

## Development

### Environment Variables

Create `conference/wrangler/.dev.vars` for local development. The minimum to boot the dev server is:

```ini
SESSION_SECRET=local-dev-secret
WEB_URL=http://localhost:3800
```

Admin login uses **magic links**. Locally, leave `RESEND_API_KEY` empty — the dev server prints the magic-link URL to the console instead of sending email. Add yourself to the `auth_allowlist` D1 table to log in (the initial migration seeds `jake@ginnivan.net`):

```bash
pnpm wrangler d1 execute dddperth-voting-local --local --command \
  "INSERT INTO auth_allowlist (email, name, added_at) VALUES ('you@example.com', 'You', unixepoch())"
```

The full list of recognised variables is the `CloudflareEnv` interface in `core/website/app/remix-app-load-context.ts`. See [`core/docs/deploy.md`](./core/docs/deploy.md) (in ddd-core) for what each one does and which are needed in production.

### Commands

```bash
pnpm start                 # Dev server (Vite + Cloudflare workerd)
pnpm build                 # Production build
pnpm lint
pnpm typecheck
pnpm test                  # Build, then unit tests
pnpm e2e                   # Accessibility, SEO and date-state suites
pnpm vr                    # Visual regression, in Docker
pnpm d1-migrate-local      # Apply D1 migrations locally
pnpm core:status           # What core/ has that ddd-core doesn't, and the reverse
```

CI runs the staging and production migrations and deploys. See [Deployment](#deployment).

### D1 Database

Local D1 data is stored in `core/website/.wrangler/state/`. To inspect data:

```bash
pnpm wrangler d1 execute dddperth-voting-local --local --command "SELECT * FROM voting_sessions"
```

## Deployment

Production deploys on every push to `main`. Staging deploys when an authorised user comments `/deploy-staging` on a pull request. See [`core/docs/deploy.md`](./core/docs/deploy.md) for setup, secrets, and the provisioning script.

## ParkUI

This project uses [Park UI](https://park-ui.com) as the UI framework.

Add components using the CLI:

```bash
pnpm parkui add <component>
```

The generator downloads `@park-ui/cli@1.0.1` on demand; it is not installed with the workspace dependencies.
