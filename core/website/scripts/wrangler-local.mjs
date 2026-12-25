#!/usr/bin/env node
// Runs wrangler against the conference's local config, wherever that is.
// Usage: node scripts/wrangler-local.mjs <types|dev> [args]
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { conferenceDir, websiteDir } from './conference-dir.ts'

const config = path.join(conferenceDir, 'wrangler', 'local.jsonc')
const result = spawnSync('pnpm', ['exec', 'wrangler', ...process.argv.slice(2), '-c', config], {
    stdio: 'inherit',
    cwd: websiteDir,
})
process.exit(result.status ?? 1)
