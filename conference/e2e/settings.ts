/**
 * Dates the e2e and visual suites need from the conference layer. Core owns
 * the suites and the *states* they cover; a conference owns *when* its own
 * states happen. The visual baselines live beside this file in
 * `__screenshots__/`, because they're rendered with the conference's theme.
 *
 * Literals rather than values read from the manifest: a year config can pull
 * in JSON that Node's loader rejects without an import attribute.
 */

/**
 * The date the visual suite renders at. Pick one comfortably before your
 * conference, and clear of the edges of any window you configure (CFP, voting,
 * ticket releases, agenda published), so a small edit to a window can't flip
 * the pinned render into another state.
 *
 * DDD Perth is 2026-10-03. 2026-06-08 is 20 days from the nearest boundary of
 * any window we configure (CFP closes 06-28, voting opens 07-13).
 *
 * **Date-only, no time part.** An ISO datetime's colons must be
 * percent-encoded to survive the cookie header. When they aren't, nothing
 * errors: the cookie is silently ignored and the page renders at the live clock.
 */
export const VISUAL_DATE = '2026-06-08'

/**
 * Days between `VISUAL_DATE` and the conference date, as the countdown pill
 * renders it. Asserted by `visual.spec.ts` so a cookie that fails to apply
 * fails the run. Getting it wrong fails loudly with both numbers.
 */
export const VISUAL_EXPECTED_DAYS_LEFT = 117

/**
 * One date inside each window that changes the header's contents, for the
 * horizontal-overflow sweep. Date-only, like `VISUAL_DATE`. Leave out a state
 * your conference never reaches.
 *
 * Give a state an `expectedCta`, the header link it should show, and
 * `date-states.spec.ts` also scans the home page for accessibility on that date.
 */
export const HEADER_DATE_STATES: Array<{ name: string; date: string; expectedCta?: RegExp }> = [
    // CFP open and the first ticket release on sale: both header CTAs, the widest state.
    { name: 'CFP open, tickets on sale', date: VISUAL_DATE, expectedCta: /propose a talk/i },
    { name: 'talk voting open', date: '2026-07-15', expectedCta: /vote/i },
    { name: 'agenda published', date: '2026-09-01', expectedCta: /buy tickets/i },
    // Venue replaces About in the nav for the week before the conference.
    { name: 'conference week', date: '2026-09-28' },
    { name: 'conference day', date: '2026-10-03' },
    { name: 'after the conference', date: '2026-11-15' },
]

/**
 * ISO datetimes inside the current conference's own windows, or `undefined`
 * when it has none, in which case the specs skip.
 */
export const AGENDA_PUBLISHED_AT: string | undefined = '2026-09-01T10:00:00'
export const VOTING_OPEN_AT: string | undefined = '2026-07-15T10:00:00'
