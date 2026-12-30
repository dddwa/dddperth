import { describe, expect, it, vi } from 'vitest'
import { loader } from './app-config'

vi.mock('../../core/website/app/remix-app-load-context', () => ({
    getConferenceState: () => ({ conference: { date: '2026-09-19', sponsors: {}, year: '2026' } }),
}))

// The loader only reads `context` through the mocked getConferenceState.
const ctx = {} as never

describe('/app-config', () => {
    it('points the installed app at the /app-content pages', async () => {
        const response = loader({ context: ctx })
        const body = JSON.parse(await response.text())

        expect(response.status).toBe(200)
        expect(body.conferenceDate).toBe('2026-09-19')
        expect(body.v2).toEqual({
            support: 'https://dddperth.com/app-content/conference-day',
            after: 'https://dddperth.com/app-content/post-conference',
        })
    })
})
