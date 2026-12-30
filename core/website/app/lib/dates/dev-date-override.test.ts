import { conferenceConfigPublic } from '@conference/config/public'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FIXTURE_CONFERENCE_COOKIE } from '../../../e2e/fixtures/conference-year'
import { DEV_DATE_OVERRIDE_COOKIE, DevDateTimeProvider } from './dev-date-time-provider.server'

/**
 * Marker strings that must never reach a production bundle. Both sit behind
 * build-mode guards that Vite is expected to fold away.
 */
const DEV_ONLY_MARKERS = [
    { name: 'dev date override cookie', value: DEV_DATE_OVERRIDE_COOKIE, guard: 'load-context.server.ts' },
    // The Sessionize fixture interceptor reassigns globalThis.fetch. Shipping
    // it would let anyone who can set a Worker var silently reroute the site's
    // Sessionize traffic.
    { name: 'Sessionize fixture interceptor', value: 'SESSIONIZE_FIXTURE_URL', guard: 'workers/app.ts' },
    // Sponsor fixtures replace the real sponsor strip. Shipping this would let
    // anyone who can set a Worker var blank the site's sponsors — the people
    // paying for the conference.
    { name: 'sponsor fixtures', value: 'E2E_SPONSOR_FIXTURES', guard: 'cloudflare/build-config.server.ts' },
    // The fixture conference replaces the site's whole conference calendar for
    // any request carrying its cookie.
    { name: 'fixture conference cookie', value: FIXTURE_CONFERENCE_COOKIE, guard: 'load-context.server.ts' },
    // Fixture blog posts replace the real blog. Unlike the others this is a
    // build-time switch, so a leak would publish the fixtures as the blog.
    { name: 'fixture blog posts', value: 'Fixture Post: The Latest One', guard: 'vite.config.ts' },
    // The local-dev session secret is public (it's in the repo). Shipping it
    // as a fallback would let anyone forge an admin session cookie on a
    // deployment whose SESSION_SECRET went missing.
    {
        name: 'local-dev session secret',
        value: 'local-dev-session-secret-not-for-deployment',
        guard: 'cloudflare/build-config.server.ts',
    },
]

/**
 * The dev date override bypasses admin auth: anyone who can set a cookie can
 * move the site's clock, which changes voting/CFP/agenda state. That is fine
 * in `vite dev` and unacceptable in production, so the guarantee it rests on
 * — Vite statically replacing `import.meta.env.MODE` with `"production"` and
 * dead-code-eliminating the branch — needs to be *tested*, not assumed.
 *
 * `pnpm test` builds first, so the output is always this commit's. A bare
 * `pnpm test:unit` greps whatever `build/` holds, which can be stale and
 * report a false pass: only use it straight after `pnpm build`, as CI does. This asserts the cookie name appears
 * nowhere in that output. If someone later refactors the guard
 * into something Vite can't statically evaluate — a runtime `env` lookup, a
 * helper function, a ternary on a variable — this fails.
 */
describe('dev-only seams are absent from production builds', () => {
    const websiteRoot = join(__dirname, '..', '..', '..')
    const buildDir = join(websiteRoot, 'build')

    function collectFiles(dir: string): string[] {
        if (!existsSync(dir)) return []
        return readdirSync(dir).flatMap((entry) => {
            const full = join(dir, entry)
            return statSync(full).isDirectory() ? collectFiles(full) : [full]
        })
    }

    it.each(DEV_ONLY_MARKERS)('leaves no trace of the $name in the built worker', ({ value, guard }) => {
        const files = collectFiles(buildDir).filter((f) => f.endsWith('.js'))
        expect(
            files.length,
            'no built JS found. This test greps the production build, which ' +
                '`pnpm test` makes first. Run that, not a bare `vitest run`.',
        ).toBeGreaterThan(0)

        const offenders = files.filter((file) => readFileSync(file, 'utf8').includes(value))

        expect(
            offenders.map((f) => f.replace(websiteRoot, '')),
            `"${value}" leaked into the production build. The production-mode guard in ` +
                `${guard} must stay statically evaluable so Vite can drop the branch.`,
        ).toEqual([])
    })
})

describe('dev override parsing', () => {
    const headers = (value: string) => new Headers({ cookie: `${DEV_DATE_OVERRIDE_COOKIE}=${encodeURIComponent(value)}` })

    it('keeps date-only visual fixtures at local midnight', () => {
        const date = DevDateTimeProvider.fromRequest(headers('2026-10-03'))?.nowDate()
        expect(date?.toPlainDate().toString()).toBe('2026-10-03')
        expect(date?.hour).toBe(0)
        expect(date?.timeZoneId).toBe(conferenceConfigPublic.timezone)
    })

    it('preserves offset-bearing override instants', () => {
        const provider = DevDateTimeProvider.fromRequest(headers('2026-10-03T00:00Z'))
        expect(provider?.now()).toBe(Date.parse('2026-10-03T00:00Z'))
        expect(provider?.nowDate().timeZoneId).toBe(conferenceConfigPublic.timezone)
    })

    it('ignores impossible dates and malformed encodings', () => {
        expect(DevDateTimeProvider.fromRequest(headers('2026-02-30'))).toBeNull()
        expect(DevDateTimeProvider.fromRequest(new Headers({ cookie: `${DEV_DATE_OVERRIDE_COOKIE}=%invalid` }))).toBeNull()
    })
})
