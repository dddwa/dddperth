import { type RouteConfig } from '@react-router/dev/routes'
import { flatRoutes } from '@react-router/fs-routes'
import path from 'node:path'
import { conferenceDir } from '../scripts/conference-dir.ts'

// Colocated vitest files must be excluded or flatRoutes registers them as
// live routes (e.g. /voting/test) and bundles vitest into the worker.
const ignoredRouteFiles = ['**/*.test.*']

// A conference layer can add routes of its own in `routes/`, named the same
// way as these. A missing `routes/` folder adds nothing.
const conferenceRoutesDir = path.relative(import.meta.dirname, path.join(conferenceDir, 'routes'))

// The ignore globs match paths relative to app/, and `**` never crosses the
// `..` that leads out to the conference layer, so they need its prefix.
const conferenceRoutes = () =>
    flatRoutes({
        rootDirectory: conferenceRoutesDir,
        ignoredRouteFiles: ignoredRouteFiles.map((glob) => `${conferenceRoutesDir}/${glob}`),
    })

export default (async () => [
    ...(await flatRoutes({ ignoredRouteFiles })),
    ...(await conferenceRoutes()),
])() satisfies RouteConfig
