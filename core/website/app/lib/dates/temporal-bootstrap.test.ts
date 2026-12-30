import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseAst } from 'vite'
import { afterEach, expect, it, vi } from 'vitest'

type AstNode = { type: string; await?: boolean }

function hasTopLevelAwait(node: AstNode): boolean {
    if (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type)) return false
    if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await)) return true
    return Object.values(node).flat().some((child: unknown) =>
        typeof child === 'object' && child !== null && 'type' in child && hasTopLevelAwait(child as AstNode))
}

afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
})

it('imports conference configuration before initialization, then exposes real Temporal values', async () => {
    vi.stubGlobal('Temporal', undefined)
    vi.resetModules()
    const { conferenceManifest } = await import('@conference/manifest')
    const runtime = await import('./temporal')

    expect(runtime.Temporal).toBeUndefined()
    expect(() => runtime.conferenceDate('2026-10-03')).toThrow('Call initializeTemporal()')
    const first = runtime.initializeTemporal()
    expect(runtime.initializeTemporal()).toBe(first)
    await first

    expect(runtime.conferenceDate('2026-10-03')).toBeInstanceOf(runtime.Temporal.PlainDate)
    const conferences = Object.values(conferenceManifest.conferences.conferences)
    for (const conference of conferences) {
        if (conference.kind !== 'conference' || !conference.conferenceDate) continue
        expect(conference.conferenceDate).toBeInstanceOf(runtime.Temporal.ZonedDateTime)
        expect(conference.conferenceDate.timeZoneId).toBe(conferenceManifest.public.timezone)
    }
    expect(Reflect.get(globalThis, 'Temporal')).toBeUndefined()
})

const client = join(import.meta.dirname, '../../../build/client')
const javascriptFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name)
    return entry.isDirectory() ? javascriptFiles(file) : file.endsWith('.js') ? [file] : []
})

// Dev never tree-shakes, so only the production build shows whether the
// hydrateRoot call survived. Dropping it leaves a page with no interactivity and no error.
it('ships a browser bundle that still hydrates the document', () => {
    const files = javascriptFiles(client)
    expect(files.length, 'Run `pnpm test`, or `pnpm build` first, so there is a production build to check').toBeGreaterThan(0)
    const hydrates = files.some((file) => /hydrateRoot\)?\(\s*document\b/.test(readFileSync(file, 'utf8')))
    expect(hydrates, 'hydrateRoot(document, ...) is missing from build/client').toBe(true)
})

it('recognises top-level await, and only top-level', () => {
    expect(hasTopLevelAwait(parseAst('const a = await b'))).toBe(true)
    expect(hasTopLevelAwait(parseAst('for await (const a of b) {}'))).toBe(true)
    expect(hasTopLevelAwait(parseAst('async function f() { await b }; const g = async () => await b'))).toBe(false)
})

it('ships browser modules without top-level await', () => {
    const files = javascriptFiles(client)
    expect(files.length, 'Run `pnpm test`, or `pnpm build` first, so there is a production build to check').toBeGreaterThan(0)
    const offenders = files.filter((file) => hasTopLevelAwait(parseAst(readFileSync(file, 'utf8'))))
    expect(offenders).toEqual([])
})
