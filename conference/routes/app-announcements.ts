import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getConferenceState, getServices, type ContextReader } from '../../core/website/app/remix-app-load-context'

export interface GoogleFormUpdates {
    Timestamp: string
    Message: string
}

/** This route is used by the app for on the day announcements */
export async function loader({ context }: { context: ContextReader }) {
    const year = getConferenceState(context).conference.year
    const announcements = await getServices(context).announcements.getActive(year)

    return new Response(JSON.stringify(announcements), {
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': CACHE_CONTROL.announce,
            'Access-Control-Allow-Origin': '*',
        },
    })
}
