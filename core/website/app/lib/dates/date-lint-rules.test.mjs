import { spawnSync } from 'node:child_process'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { RuleTester } from 'oxlint/plugins-dev'
import { describe, expect, it, vi } from 'vitest'
import plugin from '../../../../lint-rules/date-time.mjs'

// The first typed case starts the TypeScript compiler, which can pass
// vitest's 5s default when lint and e2e share the machine.
vi.setConfig({ testTimeout: 30_000 })

const website = path.resolve(import.meta.dirname, '../../..')

RuleTester.describe = describe
RuleTester.it = it
const tester = new RuleTester({ languageOptions: { sourceType: 'module', parserOptions: { lang: 'ts' } } })

tester.run('use-date-time-provider', plugin.rules['use-date-time-provider'], {
    valid: [
        'clock.now(); clock.nowDate();',
        'function f(Temporal) { return Temporal.Now.instant(); }',
        'new Date(epochMillis);',
        'function f(Date) { return Date.now(); }',
    ],
    invalid: [
        'Temporal.Now.instant();',
        'globalThis.Temporal.Now.instant();',
        'window.Temporal.Now.instant();',
        'globalThis.Date.now();',
        'new globalThis.Date();',
        "import { Temporal as T } from 'temporal-polyfill'; T.Now.instant();",
        "import * as time from './temporal'; time.Temporal.Now.zonedDateTimeISO();",
        'Date.now();', 'const now = Date["now"];', 'new Date();', 'Date();', 'Date(123);',
    ].map((code) => ({ code, errors: [{ messageId: 'useProvider' }] })),
})

tester.run('no-native-date-calendar', plugin.rules['no-native-date-calendar'], {
    valid: [
        'new Date(epoch).toISOString();',
        'const date = new Date(epoch); date.getTime();',
        "const date = new Date(epoch); date.toLocaleDateString('en-AU', { timeZone: 'Australia/Perth' });",
        'list.toLocaleString();',
        'function f(Date) { return new Date(2026, 9, 3); }',
    ],
    invalid: [
        'new Date(epoch).getDay();',
        'new Date(2026, 9, 3);',
        'new globalThis.Date(2026, 9, 3);',
        'const date = new Date(epoch); date.setDate(1);',
        "const date = new Date(epoch); date.toLocaleDateString('en-AU');",
    ].map((code) => ({ code, errors: [{ messageId: 'useTemporal' }] })),
})

const typedCase = (expression) => ({
    filename: path.join(website, 'date-rule-fixture.ts'),
    code: `import { conferenceTime, Temporal } from './app/lib/dates/temporal';
let a = conferenceTime('2026-10-03T09:00'); const b = a.add({ hours: 1 }); ${expression}`,
})
tester.run('no-temporal-coercion', plugin.rules['no-temporal-coercion'], {
    valid: [
        typedCase('Temporal.ZonedDateTime.compare(a, b) < 0; a.epochMilliseconds - b.epochMilliseconds;'),
        typedCase('a === b; String(a); `${a}`; let millis = a.epochMilliseconds; millis += 1; millis++;'),
    ],
    invalid: ['a < b;', 'a - b;', '+a;', 'a += b;', 'a++;', 'a | 0;', '0 - a;'].map((expression) => ({ ...typedCase(expression), errors: [{ messageId: 'compare' }] })),
})

tester.run('no-temporal-coercion across Temporal types', plugin.rules['no-temporal-coercion'], {
    valid: [typedCase('const count = a.day; count < 4;')],
    invalid: ['Instant', 'PlainDate', 'PlainDateTime', 'PlainTime', 'PlainYearMonth', 'PlainMonthDay', 'Duration']
        .map((type) => ({
            ...typedCase(`declare const value: Temporal.${type} | undefined; value < 0;`),
            errors: [{ messageId: 'compare' }],
        })),
})

// Check the shipped configuration as well as the rules: a glob that misses
// conference/ leaves it silently unchecked. A fork's own conference/ sits
// above core/; ddd-core has only the stub.
const core = path.resolve(website, '..')
const fork = path.resolve(core, '..')
const configs = [
    [fork, 'conference/config/zz-lint-fixture.ts'],
    [core, 'conference-stub/config/zz-lint-fixture.ts'],
    [core, 'website/app/lib/zz-lint-fixture.ts'],
].filter(([root, file]) => existsSync(path.join(root, path.dirname(file))))

it.each(configs)('enforces the date contract in %s/%s', (root, file) => {
    const target = path.join(root, file)
    const dates = path.relative(path.dirname(target), path.join(core, 'libs/conference-config/src/dates.ts'))
    writeFileSync(target, `
        import { Temporal as Imported } from '${dates}'
        import 'temporal-polyfill/global'
        const day = Imported.PlainDate.from('2026-10-03')
        export const results = [day < day, Date.now(), new Date(2026, 9, 3), Temporal.PlainDate]
        // oxlint-disable-next-line dates/use-date-time-provider -- A documented operational clock.
        export const written = Date.now()
    `)
    try {
        const { stdout } = spawnSync(process.execPath, [path.join(core, 'scripts/lint.mjs'), '--format', 'json', target], { cwd: root, encoding: 'utf8' })
        expect(JSON.parse(stdout).diagnostics.map(({ code }) => code).sort()).toEqual([
            'dates(no-native-date-calendar)',
            'dates(no-temporal-coercion)',
            'dates(use-date-time-provider)',
            'eslint(no-restricted-globals)',
            'eslint(no-restricted-imports)',
        ])
    } finally {
        rmSync(target)
    }
})
