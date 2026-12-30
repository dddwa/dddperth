import { getYearConfig } from '../../core/website/app/lib/get-year-config.server'
import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getScheduleGrid } from '../../core/website/app/lib/sessionize.server'
import { getConferenceState, type ContextReader } from '../../core/website/app/remix-app-load-context'

export async function loader({ context }: { context: ContextReader }) {
    const yearConfig = getYearConfig(context, getConferenceState(context).conference.year)

    if (yearConfig.kind === 'cancelled') {
        throw new Response(JSON.stringify({ message: 'No sessionize endpoint for year' }), { status: 404 })
    }

    if (yearConfig.sessions?.kind === 'sessionize' && !yearConfig.sessions.sessionizeEndpoint) {
        throw new Response(JSON.stringify({ message: 'No sessionize endpoint for year' }), { status: 404 })
    }

    const schedules: Awaited<ReturnType<typeof getScheduleGrid>> =
        yearConfig.sessions?.kind === 'sessionize' && yearConfig.sessions.sessionizeEndpoint
            ? await getScheduleGrid({
                  sessionizeEndpoint: yearConfig.sessions.sessionizeEndpoint,
              })
            : // TODO Deal with data type
              []

    const patchedSchedules = schedules.map((schedule) => {
        const patchedTimeSlot = schedule.timeSlots.map((timeSlot) => {
            const patchedRooms = timeSlot.rooms.map((slotRooms) => {
                if (slotRooms.session.isServiceSession) {
                    // We need to override the room for service sessions
                    return { ...slotRooms, session: { ...slotRooms.session, room: 'Level 3' } }
                }

                return slotRooms
            })

            return { ...timeSlot, rooms: patchedRooms }
        })

        return {
            ...schedule,
            timeSlots: patchedTimeSlot,
        }
    })

    return new Response(JSON.stringify(patchedSchedules), {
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
