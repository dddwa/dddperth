import { getYearConfig } from '../../core/website/app/lib/get-year-config.server'
import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getConfSessions } from '../../core/website/app/lib/sessionize.server'
import { getConferenceState, type ContextReader } from '../../core/website/app/remix-app-load-context'

export async function loader({ context }: { context: ContextReader }) {
    const yearConfig = getYearConfig(context, getConferenceState(context).conference.year)

    const sessions =
        yearConfig.kind !== 'cancelled' &&
        yearConfig.sessions?.kind === 'sessionize' &&
        yearConfig.sessions.sessionizeEndpoint
            ? await getConfSessions({
                  sessionizeEndpoint: yearConfig.sessions.sessionizeEndpoint,
              })
            : []

    const patchedSessions = sessions.map((session) => {
        if (session.isServiceSession) {
            // We need to override the room for service sessions
            session.room = 'Level 3'
        }

        return session
    })

    return new Response(JSON.stringify(patchedSessions), {
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': CACHE_CONTROL.schedule,
            'Access-Control-Allow-Origin': '*',
        },
    })
}

export function headers({ loaderHeaders }: { loaderHeaders: Headers }) {
    return loaderHeaders
}
