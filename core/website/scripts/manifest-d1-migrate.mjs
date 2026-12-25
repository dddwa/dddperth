#!/usr/bin/env node
/**
 * Resolves the conference's D1 database name for the chosen env and shells out
 * to `wrangler d1 migrations apply`. Hard-coding the DB name in a package
 * script would couple core to whichever fork built it; reading the name
 * from /conference/manifest.ts means core works for any fork unchanged.
 *
 * Usage: node scripts/manifest-d1-migrate.mjs <local|staging|production>
 */

import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { conferenceDir, websiteDir } from './conference-dir.ts'

const env = process.argv[2]
if (env !== 'local' && env !== 'staging' && env !== 'production') {
    console.error(`usage: manifest-d1-migrate.mjs <local|staging|production>`)
    process.exit(1)
}

// d1DatabaseName lives in build-manifest.ts (per-env deployment config), not
// the runtime manifest.
const manifestPath = resolve(conferenceDir, 'build-manifest.ts')

// We don't import the TS manifest directly (no ts-node here); instead scan it
// for the d1DatabaseName.<env> string. Manifest is hand-written ts so a
// targeted regex is robust enough — and avoids dragging the TS compiler into
// the deploy path.
const source = readFileSync(manifestPath, 'utf8')
const blockMatch = source.match(/d1DatabaseName\s*:\s*\{([^}]+)\}/)
if (!blockMatch) {
    console.error(`Could not locate d1DatabaseName block in ${manifestPath}`)
    process.exit(1)
}
const fieldMatch = blockMatch[1].match(new RegExp(`${env}\\s*:\\s*['\"]([^'\"]+)['\"]`))
if (!fieldMatch) {
    console.error(`Could not find d1DatabaseName.${env} in ${manifestPath}`)
    process.exit(1)
}
const dbName = fieldMatch[1]

// The wrangler config itself sets migrations_dir to <website>/migrations.
const wranglerConfig = resolve(conferenceDir, 'wrangler', `${env}.jsonc`)
const args = ['wrangler', 'd1', 'migrations', 'apply', dbName, '-c', wranglerConfig]
if (env === 'local') {
    // Wrangler defaults --persist-to to .wrangler/state next to the *config*
    // file, but @cloudflare/vite-plugin reads from .wrangler/state next to
    // the *Vite root* (website/). Pin both to the website root so the dev
    // server sees migrations applied here.
    args.push('--local', '--persist-to', resolve(websiteDir, '.wrangler/state'))
} else {
    args.push('--remote')
}

console.log(`Running: pnpm exec ${args.join(' ')}`)
const result = spawnSync('pnpm', ['exec', ...args], {
    stdio: 'inherit',
    cwd: websiteDir,
})
process.exit(result.status ?? 0)
