import { createElement, type ReactNode } from 'react'
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { toAppCode, toAppNodes } from './app-content.$'

const page = `---
title: 'Conference Day'
---

## Getting There

Our [Venue](/venue) page has more information.

-   **Josh Sewell** - 0459 478 757

{props.conference.handbook && \`[Download handbook (PDF)](\${props.conference.handbook})\`}
`

// The installed app's side of the contract.
function evaluate(code: string) {
    // oxlint-disable-next-line typescript/no-implied-eval -- The app evaluates the served code this way.
    return new Function('React', 'ReactDOM', '_jsx_runtime', code)(React, ReactDOM, jsxRuntime) as {
        default: (props: { components?: Record<string, unknown> }) => ReactNode
        frontmatter: Record<string, unknown>
    }
}

const render = (source: string, components?: Record<string, unknown>) =>
    renderToStaticMarkup(createElement(evaluate(toAppCode(toAppNodes(source), {})).default, { components }))

describe('/app-content', () => {
    it('turns each line into a heading or paragraph, keeping links and bold', () => {
        expect(render(page)).toBe(
            '<h2>Getting There</h2>' +
                '<p>Our <a href="/venue">Venue</a> page has more information.</p>' +
                '<p>• <strong>Josh Sewell</strong> - 0459 478 757</p>',
        )
    })

    it('returns the frontmatter beside the component', () => {
        const { frontmatter } = evaluate(toAppCode([], { title: 'Conference Day' }))

        expect(frontmatter).toEqual({ title: 'Conference Day' })
    })

    it('lets the app swap any tag for its own component, as MDX did', () => {
        const html = render(page, {
            a: ({ href, children }: { href: string; children: ReactNode }) => createElement('x-link', { to: href }, children),
            wrapper: ({ children }: { children: ReactNode }) => createElement('x-page', null, children),
        })

        expect(html).toMatch(/^<x-page>/)
        expect(html).toContain('<x-link to="/venue">Venue</x-link>')
        expect(html).not.toContain('<a ')
    })
})
