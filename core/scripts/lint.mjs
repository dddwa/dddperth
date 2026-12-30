/**
 * Runs oxlint over the whole repo with core's config, from core or from a
 * fork's root. Core supplies oxlint, so its type-aware helper is only
 * installed here, and oxlint would look for it in the fork.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const core = path.resolve(import.meta.dirname, '..')
const bin = (name) => path.join(core, 'node_modules/.bin', name)

const { status } = spawnSync(bin('oxlint'), ['-c', path.join(core, '.oxlintrc.json'), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, OXLINT_TSGOLINT_PATH: bin('tsgolint') },
})
process.exit(status ?? 1)
