import { getYearConfig } from '../../core/website/app/lib/get-year-config.server'
import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getConfSpeakers } from '../../core/website/app/lib/sessionize.server'
import { getConferenceState, type ContextReader } from '../../core/website/app/remix-app-load-context'

export async function loader({ context }: { context: ContextReader }) {
    const yearConfig = getYearConfig(context, getConferenceState(context).conference.year)

    if (yearConfig.kind === 'cancelled') {
        throw new Response(JSON.stringify({ message: 'No sessionize endpoint for year' }), { status: 404 })
    }

    const speakers: Awaited<ReturnType<typeof getConfSpeakers>> =
        yearConfig.sessions?.kind === 'sessionize' && yearConfig.sessions.sessionizeEndpoint
            ? await getConfSpeakers({
                  sessionizeEndpoint: yearConfig.sessions.sessionizeEndpoint,
              })
            : []

    return new Response(JSON.stringify(speakers), {
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': CACHE_CONTROL.schedule,
            'Access-Control-Allow-Origin': '*',
        },
    })
}

export function headers({ loaderHeaders }: { loaderHeaders: Headers }) {
    // Inherit the caching headers from the loader so we don't cache 404s
    return loaderHeaders
}
