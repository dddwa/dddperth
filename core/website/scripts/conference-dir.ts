/**
 * Finds the conference layer, so nothing in core has to be edited per layout:
 *
 *   - fork:                 <root>/core/website  + <root>/conference
 *   - ddd-core standalone:  <root>/website       + <root>/conference-stub
 *
 * The fork location is checked first because a fork also contains
 * `core/conference-stub`. Only Node code (configs and scripts) needs this. App
 * code goes through the `@conference/*` aliases in tsconfig.json, which list
 * the same two locations in the same order.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

export const websiteDir = path.resolve(import.meta.dirname, '..')

const candidates = [
    path.resolve(websiteDir, '..', '..', 'conference'),
    path.resolve(websiteDir, '..', 'conference-stub'),
]

const found = candidates.find((dir) => existsSync(path.join(dir, 'build-manifest.ts')))
if (!found) {
    throw new Error(`No conference layer found. Expected build-manifest.ts in one of:\n  ${candidates.join('\n  ')}`)
}

export const conferenceDir = found

/** Where `pnpm-workspace.yaml` lives: the fork's root, or ddd-core's. */
export const workspaceRoot = path.dirname(conferenceDir)
